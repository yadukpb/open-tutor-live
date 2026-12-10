"""Fetch the pinned BSD-2-Clause Smart Turn model for same-origin browser serving."""
import argparse
import hashlib
from pathlib import Path
import urllib.request

URL = "https://huggingface.co/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx?download=true"
SHA = "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f"

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Use an already downloaded file")
    args = parser.parse_args()
    output = Path(__file__).resolve().parents[1] / "apps/web/public/models/smart-turn-v3.2-cpu.onnx"
    if args.source:
        data = args.source.read_bytes()
    elif output.exists() and hashlib.sha256(output.read_bytes()).hexdigest() == SHA:
        data = output.read_bytes()
    else:
        with urllib.request.urlopen(URL, timeout=120) as response:
            data = response.read(20 * 1024 * 1024)
    if hashlib.sha256(data).hexdigest() != SHA:
        raise SystemExit("Model SHA256 mismatch; refusing to install")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(data)
    print(f"Verified model installed: {output} ({len(data)} bytes)")
