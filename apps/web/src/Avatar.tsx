import { useEffect, useState } from "react";

export type TutorMood = "ready" | "speaking" | "listening" | "encouraging";
export type MouthCue = "rest" | "open" | "wide" | "round" | "closed";

/** Original fictional portrait frames. A photorealistic visual preview, not generated live video. */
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
    const interval = window.setInterval(() => setMouthOpen((open) => !open), 210);
    return () => window.clearInterval(interval);
  }, [mood, reduced, mouthCue]);

  const expression =
    mood === "listening"
      ? "listening"
      : mood === "encouraging"
        ? "encouraging"
        : "ready";

  return (
    <div
      className={`avatar-canvas portrait-avatar${reduced ? " reduced" : ""}`}
      role="img"
      aria-label={`Asha, your tutor, ${mood}`}
    >
      {failed ? (
        <div className="avatar-fallback" aria-hidden="true">◡</div>
      ) : (
        <>
          <img
            className="portrait-avatar-base"
            src={`/asha/${expression}.webp`}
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
          <span className="portrait-avatar-disclosure" aria-hidden="true">
            AI tutor · portrait preview
          </span>
        </>
      )}
    </div>
  );
}
