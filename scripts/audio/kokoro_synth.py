#!/usr/bin/env python3
"""
Batch local Kokoro-82M ONNX synthesizer invoked by `scripts/audio/voices.mjs`.
Loads the ONNX model and voice pack once per batch for fast synthesis.

Usage:
  python scripts/audio/kokoro_synth.py --batch <jobs.json>
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path

INLINE_TAG_RE = re.compile(r"<[^>]+>")


def default_model_dir() -> Path:
    env_dir = os.environ.get("KOKORO_MODEL_DIR", "").strip()
    if env_dir:
        return Path(env_dir)
    return Path.home() / ".cache" / "kokoro-onnx"


def clean_text_for_kokoro(text: str) -> str:
    cleaned = INLINE_TAG_RE.sub(" ", text)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch-synthesize WAV files with Kokoro-82M ONNX.")
    parser.add_argument("--batch", required=True, help="Path to JSON array of {id, wav, text, voice, lang, speed}")
    args = parser.parse_args()

    batch_path = Path(args.batch)
    jobs = json.loads(batch_path.read_text(encoding="utf-8"))
    if not jobs:
        print("[kokoro] Empty batch, nothing to do.")
        return

    model_dir = default_model_dir()
    onnx_path = model_dir / "kokoro-v1.0.onnx"
    voices_path = model_dir / "voices-v1.0.bin"
    if not onnx_path.exists() or not voices_path.exists():
        print(
            f"[kokoro] Missing model files in {model_dir} (expected kokoro-v1.0.onnx and voices-v1.0.bin).",
            file=sys.stderr,
        )
        sys.exit(2)

    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro

    t0 = time.perf_counter()
    kokoro = Kokoro(str(onnx_path), str(voices_path))
    available = set(kokoro.get_voices())
    print(f"[kokoro] Loaded model in {time.perf_counter() - t0:.2f}s ({len(available)} voices)")

    for job in jobs:
        job_id = job["id"]
        wav_path = Path(job["wav"])
        wav_path.parent.mkdir(parents=True, exist_ok=True)
        turns = job.get("turns")
        t1 = time.perf_counter()

        if isinstance(turns, list) and len(turns) > 0:
            segments = []
            sample_rate = None
            for idx, turn in enumerate(turns):
                voice = turn["voice"]
                if voice not in available:
                    raise ValueError(f"Voice '{voice}' for '{job_id}' turn {idx} not found in {voices_path}")
                lang = turn.get("lang") or ("en-gb" if voice.startswith("b") else "en-us")
                speed = float(turn.get("speed", 1.0))
                text = clean_text_for_kokoro(turn["text"])
                if not text:
                    raise ValueError(f"Empty text after stripping tags for '{job_id}' turn {idx}")
                seg, sr = kokoro.create(text, voice=voice, speed=speed, lang=lang)
                sample_rate = sr
                segments.append(np.asarray(seg, dtype=np.float32))
                if idx < len(turns) - 1:
                    pause_sec = float(turn.get("pauseSec", 0.26))
                    segments.append(np.zeros(max(1, int(sr * pause_sec)), dtype=np.float32))
            samples = np.concatenate(segments)
            sf.write(str(wav_path), samples, sample_rate)
            voices_used = ",".join(dict.fromkeys(t["voice"] for t in turns))
            print(f"[kokoro] done {job_id} (multi:{voices_used}, {time.perf_counter() - t1:.2f}s)")
        else:
            voice = job["voice"]
            if voice not in available:
                raise ValueError(f"Voice '{voice}' for '{job_id}' not found in {voices_path}")
            lang = job.get("lang") or ("en-gb" if voice.startswith("b") else "en-us")
            speed = float(job.get("speed", 1.0))
            text = clean_text_for_kokoro(job["text"])
            if not text:
                raise ValueError(f"Empty text after stripping tags for '{job_id}'")

            samples, sample_rate = kokoro.create(text, voice=voice, speed=speed, lang=lang)
            sf.write(str(wav_path), samples, sample_rate)
            print(f"[kokoro] done {job_id} ({voice}, {lang}, {time.perf_counter() - t1:.2f}s)")


if __name__ == "__main__":
    main()
