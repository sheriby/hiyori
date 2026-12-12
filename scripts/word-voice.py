"""Local, lazy VOICEVOX synthesis for the dictionary and readings."""
from pathlib import Path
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
voices = project / "assets" / "voices"
intro = (voices / "2/sample.mp3").read_bytes()[: 44 * 240]
lame = shutil.which("lame") or "/opt/homebrew/bin/lame"
library = next(runtime.glob("voicevox_onnxruntime-*/lib/libvoicevox_onnxruntime.dylib"))
ort = Onnxruntime.load_once(filename=str(library))
dictionary = OpenJtalk(str(runtime / "open_jtalk_dic_utf_8-1.11"))
engine = Synthesizer(ort, dictionary, acceleration_mode="CPU", cpu_num_threads=2)
with VoiceModelFile.open(str(runtime / "0.vvm")) as model:
    engine.load_voice_model(model)


def reading(text):
    return "".join(m.text for phrase in dictionary.analyze(text) for m in phrase.moras)


def synthesize(actor, number, word, kana):
    output = voices / str(actor) / f"{number}.mp3"
    if output.is_file():
        return
    text = word if word == kana or reading(word) == reading(kana) else kana
    query = engine.create_audio_query(text, actor)
    query.speed_scale = (0.94 if int(number[1:-2]) < 144 else 1.0) if number.startswith("p") else 0.9
    query.pre_phoneme_length = 0.085
    query.post_phoneme_length = 0.115
    if len(query.accent_phrases) == 1 and len(query.accent_phrases[0].moras) == 1:
        mora = query.accent_phrases[0].moras[0]
        mora.vowel_length = max(0.19, mora.vowel_length)
    with wave.open(io.BytesIO(engine.synthesis(query, actor)), "rb") as audio:
        assert audio.getframerate() == 24000
        samples = np.frombuffer(audio.readframes(audio.getnframes()), "<i2").astype(float)
    peak = np.max(np.abs(samples))
    if peak < 100:
        raise ValueError("silent clip")
    pcm = (samples * min(4, 27200 / peak)).astype("<i2")
    mp3 = subprocess.run(
        [lame, "--silent", "-r", "-s", "24", "-m", "m", "-b", "80", "-", "-"],
        input=pcm.tobytes(), capture_output=True, check=True,
    ).stdout
    if len(mp3) < 1800 or len(mp3) % 240:
        raise ValueError("bad encoding")
    temp = output.with_suffix(f".{os.getpid()}.part")
    temp.write_bytes(intro + mp3)
    os.replace(temp, output)


for line in sys.stdin:
    actor, number, word, kana = json.loads(line)
    try:
        synthesize(actor, number, word, kana)
    except Exception as exc:
        print(exc, file=sys.stderr)
    print(f"{actor}/{number}", flush=True)
