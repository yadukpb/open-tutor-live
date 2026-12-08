"""Render the fixed-audio Asha sample with Ampixa TalkingHead's CPU backend.

Install Ampixa TalkingHead separately; see docs/FIXED-AUDIO-DEMO.md.
"""

from pathlib import Path

from ampixa_talkinghead import Avatar


ROOT = Path(__file__).resolve().parents[1]
portrait = ROOT / "assets/avatars/asha.png"
speech = ROOT / "assets/audio/asha-line.wav"
output = ROOT / "apps/web/public/asha/asha-demo.mp4"

avatar = Avatar(portrait, renderer="onnx-cpu", network_backend="onnx")
avatar.speak(speech, output, emotion="happy", head_motion=1.2, gestures="auto")
print(f"{output} — {avatar.last_stats}")
