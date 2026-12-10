"""Render one tutor reply with a single audio track driving the face and the final MP4."""
import hashlib
import os
import sys
import tempfile
import wave
from pathlib import Path

from ampixa_talkinghead import Avatar
from piper_tts import PiperVoice

expression = sys.argv[2] if len(sys.argv) > 2 else "explaining"
text = sys.stdin.read().strip()
destination = Path(sys.argv[1])
portrait = Path(__file__).resolve().parents[1] / "assets/avatars/asha.png"
with tempfile.TemporaryDirectory(dir=destination.parent) as directory:
    wav = Path(directory) / "voice.wav"
    movie = Path(directory) / "reply.mp4"
    if expression == "listening":
        with wave.open(str(wav), "wb") as audio:
            audio.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
            audio.writeframes(bytes(2 * 16000 * 2))
    else:
        voice = PiperVoice.load(os.environ["TUTOR_PIPER_MODEL"])
        with wave.open(str(wav), "wb") as audio:
            voice.synthesize_wav(text, audio)
        del voice
    if os.getenv("TUTOR_RENDER_THREADS"):
        import onnxruntime
        onnxruntime.set_global_thread_pool_sizes(int(os.environ["TUTOR_RENDER_THREADS"]), 1)
    avatar = Avatar(str(portrait), renderer=os.getenv("TUTOR_RENDERER", "auto"),
                    network_backend=os.getenv("TUTOR_NETWORK_BACKEND", "auto"))
    seed = int.from_bytes(hashlib.sha256(text.encode()).digest()[:4], "big")
    emotion = {
        "explaining": "neutral",
        "encouraging": "happy",
        "curious": "surprise",
        "reassuring": "neutral",
        "listening": "neutral",
    }.get(expression, "neutral")
    gestures = ([{"t": 0.5, "type": "tilt", "dur": 1.1, "amp": 2.5}]
                if expression == "listening" else "auto")
    if expression == "explaining":
        gestures = []
    elif expression == "encouraging":
        gestures = [{"t": 0.35, "type": "nod", "dur": 0.55, "amp": 2.2}]
    elif expression in ("curious", "reassuring"):
        gestures = [{"t": 0.3, "type": "tilt", "dur": 0.8, "amp": 1.8}]
    avatar.speak(str(wav), str(movie), emotion=emotion, head_motion=1.0,
                 gestures=gestures, seed=seed)
    movie.replace(destination)
