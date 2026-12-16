"""Local, lazy VOICEVOX synthesis for the dictionary and readings."""
from pathlib import Path
from collections import OrderedDict
import io
import json
import os
import shutil
import subprocess
import sys
import wave
import numpy as np
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

project = Path(__file__).resolve().parents[1]
runtime = project / ".voicevox"
lame = shutil.which("lame") or "/opt/homebrew/bin/lame"
library = next(runtime.glob("voicevox_onnxruntime-*/lib/libvoicevox_onnxruntime.dylib"))
ort = Onnxruntime.load_once(filename=str(library))
dictionary = OpenJtalk(str(runtime / "open_jtalk_dic_utf_8-1.11"))
threads = max(1, int(os.environ.get("VOICEVOX_THREADS") or "4"))
engine = Synthesizer(ort, dictionary, acceleration_mode="CPU", cpu_num_threads=threads)
loaded = OrderedDict()


def ensure_model(pack):
    if pack in loaded:
        loaded.move_to_end(pack)
        return
    # Retain the reader and both dialogue speakers without loading every voice.
    if len(loaded) >= 3:
        engine.unload_voice_model(loaded.popitem(last=False)[1])
    with VoiceModelFile.open(str(runtime / f"{pack}.vvm")) as model:
        engine.load_voice_model(model)
        loaded[pack] = model.id


def reading(text):
    return "".join(m.text for phrase in dictionary.analyze(text) for m in phrase.moras)


def synthesize(actor, number, word, kana, pack):
    output = runtime / "cache" / str(actor) / f"{number}.mp3"
    if output.is_file():
        return
    output.parent.mkdir(parents=True, exist_ok=True)
    ensure_model(pack)
    text = word if word == kana or reading(word) == reading(kana) else kana
    query = engine.create_audio_query(text, actor)
    # Metan nearly whispers sentence-initial うん before punctuation.
    # Use the standalone reading while keeping the original pause.
    if actor == 2 and text.startswith(("うん。", "うん！", "うん、")):
        query.accent_phrases[0].moras = engine.create_audio_query("うん", actor).accent_phrases[0].moras
    # Open JTalk marks いいえ as accent=3 (rising to ~420 Hz on え), which triggers
    # a piercing 4.1 kHz vocoder whistle on Amehale Hau (actor 10). Use natural L-H-L (accent=2).
    iie_fixed = False
    for phrase in query.accent_phrases:
        if "".join(m.text for m in phrase.moras) == "イイエ" and phrase.accent != 2:
            phrase.accent = 2
            iie_fixed = True
    if iie_fixed:
        query.accent_phrases = engine.replace_mora_pitch(query.accent_phrases, actor)
        if actor == 10:
            for phrase in query.accent_phrases:
                if "".join(m.text for m in phrase.moras) == "イイエ":
                    for mora in phrase.moras:
                        if mora.pitch > 0:
                            mora.pitch -= 0.08
    if number.startswith(("w", "k")):
        query.speed_scale = 0.9
    elif number.startswith("s"):
        query.speed_scale = 1.0 if number.startswith("s5-") else 0.98
        query.pause_length_scale = 0.72
        query.intonation_scale = 1.24 if "！" in text else 1.15
    elif number.startswith("p") and int(number[1:].split("-")[0]) < 144:
        query.speed_scale = 0.96
        query.pause_length_scale = 0.75
        query.intonation_scale = 1.15
    query.pre_phoneme_length = 0.085
    query.post_phoneme_length = 0.115
    if len(query.accent_phrases) == 1 and len(query.accent_phrases[0].moras) == 1:
        mora = query.accent_phrases[0].moras[0]
        mora.vowel_length = max(0.19, mora.vowel_length)
    with wave.open(io.BytesIO(engine.synthesis(query, actor, enable_interrogative_upspeak=True)), "rb") as audio:
        assert audio.getframerate() == 24000
        samples = np.frombuffer(audio.readframes(audio.getnframes()), "<i2").astype(float)
    if actor == 10:
        # Attenuate Amehale Hau's 4.0-4.3 kHz HiFi-GAN resonance peak without dulling speech.
        spec = np.fft.rfft(samples)
        freqs = np.fft.rfftfreq(len(samples), 1.0 / 24000)
        notch_db = -6.5 * np.exp(-0.5 * ((freqs - 4100.0) / 650.0) ** 2)
        shelf_db = -2.0 / (1.0 + np.exp(-(freqs - 6500.0) / 600.0))
        spec *= 10.0 ** ((notch_db + shelf_db) / 20.0)
        samples = np.fft.irfft(spec, n=len(samples))
    peak = np.max(np.abs(samples))
    if peak < 100:
        raise ValueError("silent clip")
    gain = min(4, 27200 / peak)
    # A single transient can dominate a short word. Match its strongest
    # 100 ms to normal speech and gently limit the remaining peaks.
    if number.startswith(("w", "x", "s")) and len(kana) <= 4:
        frames = samples[:samples.size // 240 * 240].reshape(-1, 240)
        voice = np.sort(np.sqrt(np.mean(frames ** 2, axis=1)))[-10:].mean()
        if voice * gain < 4800:
            samples = 29000 * np.tanh(samples * (6800 / voice) / 29000)
            gain = 1
    pcm = (samples * gain).astype("<i2")
    mp3 = subprocess.run(
        [lame, "--silent", "-r", "-s", "24", "-m", "m", "-b", "80", "-", "-"],
        input=pcm.tobytes(), capture_output=True, check=True,
    ).stdout
    if len(mp3) < 1800 or len(mp3) % 240:
        raise ValueError("bad encoding")
    temp = output.with_suffix(f".{os.getpid()}.part")
    temp.write_bytes(mp3)
    os.replace(temp, output)


for line in sys.stdin:
    actor, number, word, kana, pack = json.loads(line)
    try:
        synthesize(actor, number, word, kana, pack)
    except Exception as exc:
        print(exc, file=sys.stderr)
    print(f"{actor}/{number}", flush=True)
