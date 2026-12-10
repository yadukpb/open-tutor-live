"""Download a bounded, attributed LiveKit English sample and prepare paced Chrome replay."""
import argparse
import array
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import urllib.parse
import urllib.request
import wave

DATASET = "livekit/eot-bench-data"


def fetch(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        return response.read()


def prepare(output, count=3):
    if not 1 <= count <= 10:
        raise ValueError("Use 1–10 rows for this smoke evaluation")
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    meta = json.loads(fetch(f"https://huggingface.co/api/datasets/{DATASET}"))
    revision = meta["sha"]
    license_name = meta["cardData"]["license"]
    if license_name != "cc-by-4.0":
        raise ValueError("Dataset license changed; review before downloading")
    query = urllib.parse.urlencode({"dataset": DATASET, "config": "en", "split": "validation", "offset": 0, "length": count})
    rows = json.loads(fetch(f"https://datasets-server.huggingface.co/rows?{query}"))["rows"]
    rate = 16000
    combined = array.array("h")
    clips = []
    with tempfile.TemporaryDirectory() as directory:
        for index, entry in enumerate(rows):
            row = entry["row"]
            source_url = row["audio"][0]["src"]
            if f"/{revision}/" not in source_url:
                raise ValueError("Dataset viewer revision differs from repository revision; retry later")
            source = Path(directory) / f"{index}.wav"
            original = fetch(source_url)
            source.write_bytes(original)
            pcm = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(source), "-ar", str(rate), "-ac", "1", "-f", "s16le", "-"])
            combined.extend(array.array("h", [0]) * (rate * 4))
            offset = len(combined) / rate * 1000
            combined.extend(array.array("h", pcm))
            audio_end = len(combined) / rate * 1000
            combined.extend(array.array("h", [0]) * (rate * 5))
            spans = [{"start_ms": offset + s["start"] * 1000, "end_ms": offset + s["end"] * 1000, "label": s["label"]} for s in row["silence_spans"]]
            clips.append({"id": row["id"], "row_index": entry["row_idx"], "audio_start_ms": offset,
                          "audio_end_ms": audio_end, "window_end_ms": len(combined) / rate * 1000,
                          "silence_spans": spans, "source_sha256": hashlib.sha256(original).hexdigest()})
    with wave.open(str(output), "wb") as target:
        target.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        target.writeframes(combined.tobytes())
    manifest = {"mode": "eot", "source": f"https://huggingface.co/datasets/{DATASET}",
                "attribution": "LiveKit, eot-bench-data, English validation", "license": license_name,
                "revision": revision, "selection": f"first {count} rows, deterministic development smoke set; not representative or held-out",
                "changes": "resampled to mono PCM16 16kHz; 4s lead +5s tail per clip; no transcript/context supplied to agent",
                "sample_rate": rate, "duration_ms": len(combined) / rate * 1000, "clips": clips,
                "sha256": hashlib.sha256(output.read_bytes()).hexdigest()}
    output.with_suffix(".json").write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--count", type=int, default=3)
    args = parser.parse_args()
    print(json.dumps(prepare(args.output, args.count), indent=2))
