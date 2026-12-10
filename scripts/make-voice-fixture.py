"""Generate a reproducible synthetic microphone fixture; no human recordings."""
import argparse
import array
import hashlib
import json
import math
from pathlib import Path
import random
import subprocess
import tempfile
import wave


def generate(output, noise_db=None):
    output = Path(output)
    if output.suffix != ".wav":
        raise ValueError("Output must end in .wav")
    if noise_db is not None and (not math.isfinite(noise_db) or not -90 <= noise_db <= -6):
        raise ValueError("Noise peak must be between -90 and -6 dBFS")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as directory:
        speech = Path(directory) / "speech.wav"
        subprocess.run(["espeak", "-s", "145", "-v", "en-us", "-w", str(speech), "give me a hint"], check=True)
        with wave.open(str(speech), "rb") as source:
            rate = source.getframerate()
            if source.getnchannels() != 1 or source.getsampwidth() != 2:
                raise ValueError("Expected mono signed 16-bit PCM")
            samples = array.array("h", source.readframes(source.getnframes()))
        active = [i for i, sample in enumerate(samples) if abs(sample) > 200]
        lead = rate * 4
        pcm = array.array("h", [0]) * lead + samples + array.array("h", [0]) * (rate * 25)
        if noise_db is not None:
            rng = random.Random(42)
            amplitude = 32767 * 10 ** (noise_db / 20)
            pcm = array.array("h", [max(-32768, min(32767, round(s + rng.uniform(-amplitude, amplitude)))) for s in pcm])
        with wave.open(str(output), "wb") as target:
            target.setparams((1, 2, rate, 0, "NONE", "not compressed"))
            target.writeframes(pcm.tobytes())
    manifest = {
        "synthetic": True, "phrase": "give me a hint", "generator": "espeak en-us 145wpm",
        "sha256": hashlib.sha256(output.read_bytes()).hexdigest(), "sample_rate": rate,
        "speech_start_ms": (lead + active[0]) / rate * 1000,
        "speech_end_ms": (lead + active[-1] + 1) / rate * 1000,
        "duration_ms": len(pcm) / rate * 1000, "noise_peak_dbfs": noise_db,
        "noise_seed": 42 if noise_db is not None else None,
        "boundary_method": "clean-source absolute amplitude >200/32768; not human turn annotation",
    }
    output.with_suffix(".json").write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--noise-dbfs", type=float)
    args = parser.parse_args()
    print(json.dumps(generate(args.output, args.noise_dbfs), indent=2))
