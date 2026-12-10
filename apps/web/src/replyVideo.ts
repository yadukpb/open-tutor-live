export const welcomeLine =
  "Let’s compare two fractions. Both wholes are the same size. Which fraction is larger: two thirds or three quarters?";

export async function playReplyVideo(
  video: HTMLVideoElement,
  text: string,
  signal: AbortSignal,
  onPlaying: () => void,
  expression: "explaining" | "encouraging" | "curious" | "reassuring",
  voiceChat = false,
) {
  let detach: (() => void) | undefined;
  let url: string | undefined;
  let assignedSource: string | undefined;
  try {
    if (text === welcomeLine) {
      assignedSource = "/asha/welcome.mp4";
    } else if (voiceChat) {
      const ticket = await fetch("/api/voice-chat-video", {
        method: "POST",
        body: text,
        signal,
      });
      if (!ticket.ok) throw new Error("Voice chat stream unavailable");
      const { src } = await ticket.json();
      assignedSource = src;
    } else {
      const response = await fetch("/api/reply-video", {
        method: "POST",
        body: text,
        signal,
        headers: {
          "X-Tutor-Expression": expression,
        },
      });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("video/mp4")
      ) {
        throw new Error("Face renderer unavailable");
      }
      const blob = await response.blob();
      signal.throwIfAborted();
      url = URL.createObjectURL(blob);
      assignedSource = url;
    }
    signal.throwIfAborted();
    if (!assignedSource) throw new Error("Missing video source");
    video.src = assignedSource;
    await new Promise<void>((resolve, reject) => {
      const finish = () => resolve();
      const fail = () => reject(new Error("Video playback failed"));
      function cleanup() {
        video.removeEventListener("playing", onPlaying);
        video.removeEventListener("ended", finish);
        video.removeEventListener("error", fail);
        signal.removeEventListener("abort", finish);
      }
      video.addEventListener("playing", onPlaying);
      video.addEventListener("ended", finish);
      video.addEventListener("error", fail);
      signal.addEventListener("abort", finish, { once: true });
      detach = cleanup;
      void video.play().catch(reject);
    });
  } finally {
    detach?.();
    if (assignedSource && video.getAttribute("src") === assignedSource) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    if (url) URL.revokeObjectURL(url);
  }
}
