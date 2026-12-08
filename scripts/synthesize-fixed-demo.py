"""Generate Asha's fixed line with Kokoro's af_heart voice.

Usage: python scripts/synthesize-fixed-demo.py MODEL.onnx VOICES.bin
The voice model is downloaded separately; see docs/FIXED-AUDIO-DEMO.md.
"""

import argparse
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro


LINE = "Oh, I see why that looks tricky. One half is the same as two fourths."
ROOT = Path(__file__).resolve().parents[1]

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("model", type=Path)
parser.add_argument("voices", type=Path)
args = parser.parse_args()

samples, sample_rate = Kokoro(str(args.model), str(args.voices)).create(
    LINE, voice="af_heart", speed=0.98, lang="en-us"
)
samples = np.clip(samples * 10 ** (6 / 20), -1.0, 1.0)
output = ROOT / "assets/audio/asha-line.wav"
sf.write(output, samples, sample_rate)
print(f"{output} — {len(samples) / sample_rate:.2f}s, {sample_rate} Hz")
