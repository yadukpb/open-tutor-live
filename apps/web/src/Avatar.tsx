import { useEffect, useState, type RefObject } from "react";

export type TutorMood =
  "ready" | "speaking" | "listening" | "thinking" | "encouraging";

export function Avatar({
  mood,
  videoRef,
  reduced,
}: {
  mood: TutorMood;
  reduced: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
}) {
  const [playing, setPlaying] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [settling, setSettling] = useState(false);
  const portrait = mood === "encouraging" ? "encouraging" : "listening";
  useEffect(() => {
    if (!playing || mood === "speaking") return;
    setSettling(true);
    const timeout = window.setTimeout(
      () => {
        videoRef.current?.pause();
        videoRef.current?.removeAttribute("src");
        videoRef.current?.load();
        setHasFrame(false);
        setSettling(false);
      },
      reduced ? 0 : 1100,
    );
    return () => window.clearTimeout(timeout);
  }, [mood, playing, reduced, videoRef]);
  return (
    <div
      className="avatar-canvas portrait-avatar"
      role="img"
      aria-label={`Asha, your tutor, ${mood}`}
    >
      <img
        className={`tutor-face portrait-base${hasFrame ? " portrait-fading" : ""}`}
        src={`/asha/${portrait}.webp`}
        alt=""
      />
      {mood === "listening" && !reduced && (
        <video
          className="tutor-face"
          src="/asha/attentive.mp4"
          poster="/asha/listening.webp"
          autoPlay
          muted
          playsInline
        />
      )}
      <video
        className={`tutor-face reply-face${playing || settling ? " reply-visible" : ""}`}
        ref={videoRef}
        playsInline
        onPlaying={() => {
          setPlaying(true);
          setHasFrame(true);
        }}
        onEnded={() => {
          setPlaying(false);
          setSettling(true);
        }}
        onEmptied={() => {
          setPlaying(false);
          setHasFrame(false);
        }}
        onPause={() => {
          setPlaying(false);
          setSettling(true);
        }}
      />
      <span className="avatar-state-indicator" aria-hidden="true">
        {mood === "encouraging" ? "NICE WORK" : mood.toUpperCase()}
      </span>
    </div>
  );
}
