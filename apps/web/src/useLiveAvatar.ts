import { useCallback, useEffect, useRef, useState } from "react";

type LiveStatus = "unconfigured" | "idle" | "connecting" | "connected" | "error";
type AvatarEvent = {
  type?: string;
  id?: string;
  cancelled?: boolean;
};
type SessionResponse = {
  session_id: string;
  ice_servers?: RTCIceServer[];
};

const baseUrl = (import.meta.env.VITE_AVATAR_BASE_URL || "").replace(/\/$/, "");
const avatarId = import.meta.env.VITE_AVATAR_ID || "asha";

function waitForIce(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      pc.removeEventListener("icegatheringstatechange", check);
      reject(new Error("Could not gather WebRTC connection details."));
    }, 10000);
    const check = () => {
      if (pc.iceGatheringState !== "complete") return;
      window.clearTimeout(timeout);
      pc.removeEventListener("icegatheringstatechange", check);
      resolve();
    };
    pc.addEventListener("icegatheringstatechange", check);
  });
}

function waitForConnection(pc: RTCPeerConnection): Promise<void> {
  if (pc.connectionState === "connected") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      pc.removeEventListener("connectionstatechange", check);
      reject(new Error("Live video could not establish a media connection."));
    }, 15000);
    const check = () => {
      if (pc.connectionState !== "connected" && pc.connectionState !== "failed" && pc.connectionState !== "closed") return;
      window.clearTimeout(timeout);
      pc.removeEventListener("connectionstatechange", check);
      if (pc.connectionState === "connected") resolve();
      else reject(new Error("Live video connection failed."));
    };
    pc.addEventListener("connectionstatechange", check);
  });
}

/** Browser adapter for a Ditto avatar-service WebRTC stream. No API secret is stored in the page. */
export function useLiveAvatar() {
  const [status, setStatus] = useState<LiveStatus>(baseUrl ? "idle" : "unconfigured");
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [hasVideo, setHasVideo] = useState(false);
  const spokenText = useRef("");
  const video = useRef<HTMLVideoElement | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const session = useRef("");
  const stream = useRef<MediaStream | null>(null);
  const epoch = useRef(0);
  const turnEpoch = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const bindVideo = useCallback((element: HTMLVideoElement | null) => {
    video.current = element;
    if (element && stream.current) {
      element.srcObject = stream.current;
      void element.play().catch(() => setError("Tap the video to allow audio playback."));
    }
  }, []);

  const post = useCallback(async (path: string, body?: unknown) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Avatar service ${response.status}: ${detail.slice(0, 120)}`);
    }
    return response.json();
  }, []);

  const disconnect = useCallback(async () => {
    ++epoch.current;
    ++turnEpoch.current;
    setSpeaking(false);
    setHasVideo(false);
    pc.current?.close();
    pc.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    const id = session.current;
    session.current = "";
    setStatus(baseUrl ? "idle" : "unconfigured");
    if (id) {
      await fetch(`${baseUrl}/v1/sessions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }).catch(() => undefined);
    }
  }, []);

  const connect = useCallback(async () => {
    if (!baseUrl || status === "connecting" || status === "connected") return;
    const token = ++epoch.current;
    setStatus("connecting");
    setError("");
    try {
      const data = (await post("/v1/sessions", { avatar: avatarId })) as SessionResponse;
      if (token !== epoch.current) {
        void fetch(`${baseUrl}/v1/sessions/${encodeURIComponent(data.session_id)}`, { method: "DELETE" });
        return;
      }
      session.current = data.session_id;
      const peer = new RTCPeerConnection({ iceServers: data.ice_servers || [] });
      pc.current = peer;
      const media = new MediaStream();
      stream.current = media;
      peer.addTransceiver("audio", { direction: "recvonly" });
      peer.addTransceiver("video", { direction: "recvonly" });
      const channel = peer.createDataChannel("tutor-events");
      channel.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as AvatarEvent;
          if (data.type === "utterance_start") setSpeaking(true);
          if (data.type === "utterance_end") setSpeaking(false);
        } catch {
          // A malformed optional event must not end the media call.
        }
      };
      peer.ontrack = (event) => {
        media.addTrack(event.track);
        if (event.track.kind === "video") setHasVideo(true);
        if (video.current && video.current.srcObject !== media) {
          video.current.srcObject = media;
          void video.current.play().catch(() =>
            setError("Tap the video to allow audio playback."),
          );
        }
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "failed" || peer.connectionState === "disconnected") {
          setError("Live avatar connection was lost. Reconnect to continue.");
          setStatus("error");
          setSpeaking(false);
        }
      };
      await peer.setLocalDescription(await peer.createOffer());
      await waitForIce(peer);
      if (token !== epoch.current) return;
      const answer = (await post(`/v1/sessions/${encodeURIComponent(data.session_id)}/offer`, {
        type: "offer",
        sdp: peer.localDescription?.sdp,
      })) as RTCSessionDescriptionInit;
      await peer.setRemoteDescription(answer);
      await waitForConnection(peer);
      if (token !== epoch.current) return;
      setStatus("connected");
      await post(`/v1/sessions/${encodeURIComponent(data.session_id)}/state`, {
        state: "listening",
      }).catch(() => undefined);
    } catch (cause) {
      if (token !== epoch.current) return;
      setError(cause instanceof Error ? cause.message : "Could not connect to live avatar.");
      setStatus("error");
      pc.current?.close();
      pc.current = null;
      const id = session.current;
      session.current = "";
      if (id) void fetch(`${baseUrl}/v1/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
    }
  }, [post, status]);

  const stop = useCallback(() => {
    const turn = ++turnEpoch.current;
    setSpeaking(false);
    const id = session.current;
    if (!id) return Promise.resolve();
    queue.current = queue.current.catch(() => undefined).then(async () => {
      await post(`/v1/sessions/${encodeURIComponent(id)}/stop`);
      if (turn !== turnEpoch.current) return;
    });
    return queue.current.catch((cause) => setError(String(cause)));
  }, [post]);

  const say = useCallback((text: string) => {
    const turn = ++turnEpoch.current;
    const id = session.current;
    if (!id || !text.trim()) return Promise.resolve();
    queue.current = queue.current.catch(() => undefined).then(async () => {
      await post(`/v1/sessions/${encodeURIComponent(id)}/stop`);
      if (turn !== turnEpoch.current) return;
      spokenText.current = text;
      await post(`/v1/sessions/${encodeURIComponent(id)}/say`, { text });
    });
    return queue.current.catch((cause) => setError(String(cause)));
  }, [post]);

  const setListening = useCallback((active: boolean) => {
    const id = session.current;
    if (!id) return;
    void post(`/v1/sessions/${encodeURIComponent(id)}/state`, {
      state: active ? "listening" : "silent_thinking",
    }).catch(() => undefined);
  }, [post]);

  useEffect(() => () => {
    pc.current?.close();
    stream.current?.getTracks().forEach((track) => track.stop());
    const id = session.current;
    if (id) void fetch(`${baseUrl}/v1/sessions/${encodeURIComponent(id)}`, { method: "DELETE", keepalive: true });
  }, []);

  return {
    configured: Boolean(baseUrl),
    status,
    error,
    speaking,
    spokenText,
    hasVideo,
    bindVideo,
    connect,
    disconnect,
    say,
    stop,
    setListening,
  };
}
