import { useEffect, useState } from "react";

export type TutorMood = "ready" | "speaking" | "listening" | "encouraging";
export type MouthCue = "rest" | "open" | "wide" | "round" | "closed";

/** Lightweight upper-body avatar presentation for CPU-only playback. */
export function Avatar({
  mood,
  reduced,
  mouthCue = "rest",
}: {
  mood: TutorMood;
  reduced: boolean;
  mouthCue?: MouthCue;
}) {
  const [failed, setFailed] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(false);

  useEffect(() => {
    if (mood !== "speaking" || reduced) {
      setMouthOpen(mood === "speaking" && mouthCue !== "closed");
      return;
    }
    const interval = window.setInterval(
      () => setMouthOpen((open) => !open),
      210,
    );
    return () => window.clearInterval(interval);
  }, [mood, reduced, mouthCue]);

  return (
    <div
      className={`avatar-canvas portrait-avatar upper-body-avatar mood-${mood}${reduced ? " reduced" : ""}`}
      role="img"
      aria-label={`Asha, your tutor, ${mood}`}
    >
      {failed ? (
        <div className="avatar-fallback" aria-hidden="true">
          ◡
        </div>
      ) : (
        <>
          <img
            className="portrait-avatar-base upper-body-base"
            src="/asha/upper-body.png"
            alt=""
            aria-hidden="true"
            onError={() => setFailed(true)}
          />
          {mood === "speaking" && (
            <img
              className={`portrait-avatar-mouth${mouthOpen && mouthCue !== "closed" ? " open" : ""}`}
              src="/asha/speaking.webp"
              alt=""
              aria-hidden="true"
              onError={() => setFailed(true)}
            />
          )}
          <span className="avatar-state-indicator" aria-hidden="true">
            {mood === "listening"
              ? "LISTENING"
              : mood === "speaking"
                ? "SPEAKING"
                : mood === "encouraging"
                  ? "NICE WORK"
                  : "READY"}
          </span>
        </>
      )}
    </div>
  );
}
