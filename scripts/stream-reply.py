"""Stream synchronized speech and picture using acoustic unit selection at 25 fps."""
import os
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BANK = ROOT / "assets/avatars/speech-units.npz"
FPS = 25
RATE = 16000


def features(audio):
    """Spectral shape and energy centered on each video-frame timestamp."""
    count = (len(audio) * FPS + RATE - 1) // RATE
    hop = RATE // FPS
    padded = np.pad(audio, (hop // 2, hop))
    windows = np.lib.stride_tricks.sliding_window_view(padded, hop)[::hop][:count]
    power = abs(np.fft.rfft(windows * np.hanning(hop))) ** 2
    edges = np.geomspace(2, power.shape[1] - 1, 19).astype(int)
    bands = np.stack([power[:, a:max(a + 1, b)].mean(axis=1)
                      for a, b in zip(edges, edges[1:])], axis=1)
    logbands = np.log(bands + 1e-7)
    shape = logbands - logbands.mean(axis=1, keepdims=True)
    energy = np.log(windows.std(axis=1) + 0.001)
    return np.column_stack((shape, 3 * energy))


def pcm(path):
    data = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path),
                                    "-vn", "-ar", str(RATE), "-ac", "1", "-f", "f32le", "-"])
    return np.frombuffer(data, dtype="<f4")


def build_bank():
    import cv2
    frames, acoustic, faces = [], [], []
    for filename in ["welcome.mp4", "asha-demo.mp4"]:
        path = ROOT / "apps/web/public/asha" / filename
        capture = cv2.VideoCapture(str(path))
        for signature in features(pcm(path)):
            ok, frame = capture.read()
            if not ok:
                break
            frame = cv2.resize(frame, (640, 480), interpolation=cv2.INTER_AREA)
            frames.append(cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 89])[1])
            faces.append(cv2.resize(frame[60:330, 200:450], (12, 12)).ravel())
            acoustic.append(signature)
        capture.release()
    np.savez(BANK, jpeg=np.concatenate(frames), offsets=np.cumsum([0] + list(map(len, frames))),
             signatures=acoustic, faces=np.array(faces, dtype=np.float32) / 255)


def select(target, bank):
    # Match one complete performance. The former per-frame search cut between
    # unrelated mouth shapes and expressions, producing face flicker.
    reference = bank["signatures"]
    scale = np.maximum(reference.std(axis=0), 0.6)
    frames = min(len(target), len(reference))
    # Keep the selected motion inside one source take. Crossing the boundary
    # between source clips makes the identity and lighting jump.
    source_ranges = ((0, 192), (192, len(reference)))
    best_start = 0
    best_cost = float("inf")
    for first, last in source_ranges:
        if last - first < frames:
            continue
        for start in range(first, last - frames + 1):
            difference = (target[:frames] - reference[start:start + frames]) / scale
            cost = float(np.mean(difference ** 2))
            if cost < best_cost:
                best_start, best_cost = start, cost
    return range(best_start, best_start + frames)


def stream(text):
    from piper_tts import PiperVoice
    with tempfile.TemporaryDirectory() as directory, np.load(BANK) as bank:
        wav = Path(directory) / "reply.wav"
        voice = PiperVoice.load(os.environ["TUTOR_PIPER_MODEL"])
        with wave.open(str(wav), "wb") as output:
            voice.synthesize_wav(text, output)
        sequence = select(features(pcm(wav)), bank)
        jpeg, offsets = bank["jpeg"], bank["offsets"]
        command = ["ffmpeg", "-v", "error", "-f", "image2pipe", "-framerate", str(FPS),
                   "-c:v", "mjpeg", "-i", "pipe:0", "-i", str(wav), "-c:v", "libx264",
                   "-threads", "2", "-preset", "ultrafast", "-tune", "zerolatency",
                   "-pix_fmt", "yuv420p", "-g", "6", "-c:a", "aac", "-shortest",
                   "-movflags", "frag_keyframe+empty_moov+default_base_moof",
                   "-flush_packets", "1", "-f", "mp4", "pipe:1"]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
            for index in sequence:
                encoder.stdin.write(jpeg[offsets[index]:offsets[index + 1]])
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("Video encoding failed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--build-bank"]:
        build_bank()
    else:
        stream(sys.stdin.read().strip())
