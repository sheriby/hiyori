"""Batch synthesize Hiyori word audio clips using local VOICEVOX Core
with Shikoku Metan (normal, speaker_id=2, 0.vvm).

Matches ../shiori/scripts/synth-shiori-words-voicevox.py prosody
(speed_scale=0.9, pre=0.085s, post=0.115s, 1-mora vowel floor 0.19s,
いいえ accent fix, short-word RMS boost/tanh limiter), and encodes directly
to 24 kHz mono 80 kbps CBR MP3 via lame with exact 240-byte MPEG-2 frames
(-t no Xing tag) to satisfy tests/audio.cjs frame-alignment checks.

Usage:
  <voicevox>/bin/python scripts/synth-words-voicevox.py <jobs.json> [--threads 4]
"""
import argparse
import io
import json
import os
import re
import shutil
import subprocess
import sys
import time
import wave
from pathlib import Path

import numpy as np
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

ROOT = Path(__file__).resolve().parents[1]
LAME = shutil.which("lame") or "/opt/homebrew/bin/lame"

# Shikoku Metan (normal) in 0.vvm
SPEAKER_ID = 2
DIGIT_RE = re.compile(r"[0-9０-９]")


def resolve_runtime_dir() -> Path:
    candidates = []
    env_dir = os.environ.get("VOICEVOX_DIR")
    if env_dir:
        candidates.append(Path(env_dir).expanduser())
    candidates.append(ROOT / ".voicevox")
    candidates.append(ROOT.parent / "shiori" / ".voicevox")
    for p in candidates:
        if p.is_dir() and (p / "0.vvm").is_file():
            return p
    checked = ", ".join(str(p) for p in candidates)
    raise SystemExit(
        f"Missing VOICEVOX runtime (0.vvm). Checked: {checked}. Set VOICEVOX_DIR to override."
    )


def hira_to_kata(s: str) -> str:
    return "".join(chr(ord(c) + 0x60) if "\u3041" <= c <= "\u3096" else c for c in s)


def norm_yomi(s: str) -> str:
    s = hira_to_kata(s)
    s = re.sub(r"[^ァ-ヴー]", "", s)
    for a, b in [
        ("オウ", "オー"), ("コウ", "コー"), ("ソウ", "ソー"), ("トウ", "トー"),
        ("ノウ", "ノー"), ("ホウ", "ホー"), ("モウ", "モー"), ("ヨウ", "ヨー"),
        ("ロウ", "ロー"), ("ゴウ", "ゴー"), ("ゾウ", "ゾー"), ("ドウ", "ドー"),
        ("ボウ", "ボー"), ("ポウ", "ポー"), ("ジョウ", "ジョー"), ("ショウ", "ショー"),
        ("チョウ", "チョー"), ("キョウ", "キョー"), ("リョウ", "リョー"),
        ("エイ", "エー"), ("ケイ", "ケー"), ("セイ", "セー"), ("テイ", "テー"),
        ("ネイ", "ネー"), ("ヘイ", "ヘー"), ("メイ", "メー"), ("レイ", "レー"),
        ("ゲイ", "ゲー"), ("ゼイ", "ゼー"), ("デイ", "デー"),
        ("イイ", "イー"), ("ユウ", "ユー"), ("ニュウ", "ニュー"), ("チュウ", "チュー"),
        ("シュウ", "シュー"), ("ジュウ", "ジュー"), ("キュウ", "キュー"),
        ("リユウ", "リュー"), ("ジャア", "ジャー"), ("ワア", "ワー"),
    ]:
        s = s.replace(a, b)
    return s


def analyze_reading(dictionary: OpenJtalk, text: str) -> str:
    return "".join(m.text for phrase in dictionary.analyze(text) for m in phrase.moras)


def choose_spoken_text(dictionary: OpenJtalk, surface: str, reading: str) -> str:
    surface = (surface or "").strip()
    reading = (reading or "").strip()
    if not reading or surface == reading:
        return surface or reading
    if DIGIT_RE.search(surface):
        return reading
    got = norm_yomi(analyze_reading(dictionary, surface))
    want = norm_yomi(reading)
    if got == want or got.replace("ワ", "ハ") == want.replace("ワ", "ハ"):
        return surface
    return reading


def encode_mp3_80k_cbr(samples: np.ndarray, sr: int = 24000) -> bytes:
    peak = float(np.max(np.abs(samples)))
    if peak < 100.0 or not np.isfinite(peak):
        raise ValueError("silent or non-finite clip")
    gain = min(4.0, 27200.0 / peak)
    # Match shiori/word-voice.py short-word loudness balancing
    if samples.size >= 240:
        frames = samples[: (samples.size // 240) * 240].reshape(-1, 240)
        voice = float(np.sort(np.sqrt(np.mean(frames ** 2, axis=1)))[-10:].mean())
        if voice > 1e-5 and voice * gain < 4800.0:
            samples = 29000.0 * np.tanh(samples * (6800.0 / voice) / 29000.0)
            gain = 1.0
    pcm = np.clip(samples * gain, -32768.0, 32767.0).astype("<i2")

    proc = subprocess.run(
        [
            LAME, "--silent", "-t", "-r",
            "-s", f"{sr / 1000:.1f}", "--resample", "24",
            "-m", "m", "-b", "80", "-", "-",
        ],
        input=pcm.tobytes(),
        capture_output=True,
        check=True,
    )
    mp3 = proc.stdout
    if len(mp3) <= 1500 or len(mp3) % 240 != 0:
        raise ValueError(f"bad mp3 frame alignment or size: {len(mp3)} bytes")
    return mp3


def synthesize_word(
    engine: Synthesizer,
    dictionary: OpenJtalk,
    surface: str,
    reading: str,
) -> tuple[str, bytes]:
    spoken = choose_spoken_text(dictionary, surface, reading)
    query = engine.create_audio_query(spoken, SPEAKER_ID)

    # Fix いいえ pitch accent (Open JTalk defaults to accent=3; natural is L-H-L accent=2).
    iie_fixed = False
    for phrase in query.accent_phrases:
        if "".join(m.text for m in phrase.moras) == "イイエ" and phrase.accent != 2:
            phrase.accent = 2
            iie_fixed = True
    if iie_fixed:
        query.accent_phrases = engine.replace_mora_pitch(query.accent_phrases, SPEAKER_ID)

    query.speed_scale = 0.9
    query.pre_phoneme_length = 0.085
    query.post_phoneme_length = 0.115

    # Give 1-mora words a natural vowel duration floor so they don't clip too abruptly.
    if len(query.accent_phrases) == 1 and len(query.accent_phrases[0].moras) == 1:
        mora = query.accent_phrases[0].moras[0]
        mora.vowel_length = max(0.19, mora.vowel_length)

    wav_bytes = engine.synthesis(query, SPEAKER_ID, enable_interrogative_upspeak=True)
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = wf.getframerate()
        if sr != 24000:
            raise ValueError(f"unexpected sample rate: {sr}")
        samples = np.frombuffer(wf.readframes(wf.getnframes()), "<i2").astype(np.float64)

    return spoken, encode_mp3_80k_cbr(samples, sr)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Synthesize Hiyori word MP3s with VOICEVOX Shikoku Metan."
    )
    parser.add_argument("jobs", help="Path to JSON array of {abs, clip, raw_jp, kana}")
    parser.add_argument(
        "--threads",
        type=int,
        default=max(1, int(os.environ.get("VOICEVOX_THREADS") or "4")),
    )
    args = parser.parse_args()

    jobs_path = Path(args.jobs)
    jobs = json.loads(jobs_path.read_text(encoding="utf-8"))
    if not jobs:
        print("No word jobs to synthesize.", flush=True)
        return

    runtime = resolve_runtime_dir()
    vvm_path = runtime / "0.vvm"
    lib_candidates = list(runtime.glob("voicevox_onnxruntime-*/lib/libvoicevox_onnxruntime.dylib"))
    if not lib_candidates:
        raise SystemExit(f"Missing libvoicevox_onnxruntime.dylib under {runtime}")
    dic_dir = runtime / "open_jtalk_dic_utf_8-1.11"
    if not dic_dir.is_dir():
        raise SystemExit(f"Missing Open JTalk dictionary at {dic_dir}")

    print(
        f"Hiyori VOICEVOX Shikoku Metan (spk={SPEAKER_ID}, runtime={runtime}): "
        f"{len(jobs)} words to synthesize",
        flush=True,
    )

    t0 = time.time()
    ort = Onnxruntime.load_once(filename=str(lib_candidates[0]))
    dictionary = OpenJtalk(str(dic_dir))
    engine = Synthesizer(ort, dictionary, acceleration_mode="CPU", cpu_num_threads=args.threads)
    with VoiceModelFile.open(str(vvm_path)) as model:
        engine.load_voice_model(model)

    print(f"VOICEVOX engine loaded in {time.time() - t0:.1f}s (threads={args.threads})", flush=True)

    done = 0
    failed = 0
    fallback_count = 0
    t_synth = time.time()

    for job in jobs:
        clip = job.get("clip", "")
        surface = job.get("raw_jp", "")
        reading = job.get("kana") or surface
        out_path = Path(job["abs"])
        out_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            spoken, mp3 = synthesize_word(engine, dictionary, surface, reading)
            if spoken != surface:
                fallback_count += 1
            tmp = out_path.with_suffix(".part")
            tmp.write_bytes(mp3)
            os.replace(tmp, out_path)
            done += 1
            if done == 1 or done % 100 == 0 or done == len(jobs):
                elapsed = time.time() - t_synth
                rate = elapsed / done
                eta = rate * (len(jobs) - done)
                print(
                    f"  [{done}/{len(jobs)}] {rate:.2f}s/clip | ETA {eta/60:.1f}m | {clip} -> {spoken}",
                    flush=True,
                )
        except Exception as exc:
            failed += 1
            print(f"  FAIL {clip} ({surface}/{reading}): {exc}", flush=True)

    print(
        f"DONE! synthesized={done}, failed={failed}, kana_fallback={fallback_count}, "
        f"elapsed={(time.time() - t0):.1f}s",
        flush=True,
    )
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
