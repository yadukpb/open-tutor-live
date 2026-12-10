import importlib.util
from pathlib import Path
import unittest
import shutil
import tempfile
import wave

spec = importlib.util.spec_from_file_location("voice_eval", Path(__file__).parents[1] / "scripts/evaluate-voice.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
fixture_spec = importlib.util.spec_from_file_location("voice_fixture", Path(__file__).parents[1] / "scripts/make-voice-fixture.py")
fixture_module = importlib.util.module_from_spec(fixture_spec)
fixture_spec.loader.exec_module(fixture_module)


def fixture():
    return {"schema_version": 1, "metadata": {
        "commit": "fixture", "hardware": "synthetic", "browser": "synthetic",
        "audio_device": "synthetic", "output_route": "synthetic", "models": ["fixture"],
        "measurement_method": "synthetic_fixture"}, "observations": [
        {"scenario": "reply", "run": 1, "condition": "warm", "kind": "reply",
         "start_ms": 1000, "end_ms": 12000, "first_meaningful_audio_ms": 1800,
         "premature_reply": False,
         "unexpected_output": False, "false_stop": False}]}


class EvaluationTests(unittest.TestCase):
    def test_fixture_rejects_invalid_noise_and_file_type(self):
        with self.assertRaises(ValueError):
            fixture_module.generate("wrong.mp3")
        for level in (float("nan"), 0, -100):
            with self.assertRaises(ValueError):
                fixture_module.generate("unused.wav", level)

    @unittest.skipUnless(shutil.which("espeak"), "espeak is needed for audio generation")
    def test_fixture_is_reproducible_with_known_speech_and_silence(self):
        with tempfile.TemporaryDirectory() as directory:
            first = Path(directory) / "first.wav"
            second = Path(directory) / "second.wav"
            a = fixture_module.generate(first, -30)
            b = fixture_module.generate(second, -30)
            self.assertEqual(a["sha256"], b["sha256"])
            self.assertLess(a["speech_start_ms"], a["speech_end_ms"])
            self.assertGreater(a["duration_ms"] - a["speech_end_ms"], 25000)
            with wave.open(str(first), "rb") as wav:
                self.assertEqual(wav.getnchannels(), 1)
                self.assertEqual(wav.getsampwidth(), 2)

    def test_latency_is_not_a_release_pass_without_sample_coverage(self):
        report = module.score(fixture())
        self.assertTrue(report["synthetic"])
        self.assertEqual(report["results"]["warm"]["reply_latency"]["p50_ms"], 800)
        self.assertEqual(report["results"]["warm"]["gate"], "insufficient_evidence")

    def test_missing_reply_is_counted_and_fails(self):
        data = fixture()
        data["observations"][0]["first_meaningful_audio_ms"] = None
        result = module.score(data)["results"]["warm"]
        self.assertEqual(result["response_rate"], 0)
        self.assertEqual(result["gate"], "fail")
        self.assertEqual(result["reply_latency"]["n"], 0)

    def test_short_missing_window_is_rejected(self):
        data = fixture()
        data["observations"][0].update(first_meaningful_audio_ms=None, end_ms=2000)
        with self.assertRaises(ValueError):
            module.score(data)

    def test_duplicate_and_invalid_clock_are_rejected(self):
        data = fixture()
        data["observations"].append(dict(data["observations"][0]))
        with self.assertRaises(ValueError):
            module.score(data)
        data = fixture()
        data["observations"][0]["first_meaningful_audio_ms"] = float("nan")
        with self.assertRaises(ValueError):
            module.score(data)

    def test_noise_false_stop_and_ignored_interruption_fail(self):
        for kind in ("noise", "interruption"):
            data = fixture()
            data["observations"][0].update(kind=kind, false_stop=kind == "noise")
            self.assertEqual(module.score(data)["results"]["warm"]["gate"], "fail")

    def test_quantiles_use_nearest_rank(self):
        self.assertEqual(module.quantiles(list(range(1, 101)))["p95_ms"], 95)


if __name__ == "__main__":
    unittest.main()
