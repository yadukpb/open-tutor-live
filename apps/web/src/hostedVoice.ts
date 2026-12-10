import { traceVoice } from "./voiceTrace";

export class HostedVoice {
  private peer: RTCPeerConnection | null = null;
  private microphone: MediaStream | null = null;
  private audio: HTMLAudioElement | null = null;
  private channel: RTCDataChannel | null = null;
  private epoch = 0;
  private lifetime: ReturnType<typeof setTimeout> | null = null;
  private abort: AbortController | null = null;
  constructor(private status: (text: string) => void) {}
  async connect() {
    this.close();
    const epoch = this.epoch;
    this.abort = new AbortController();
    this.status("Requesting microphone…");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (epoch !== this.epoch) { media.getTracks().forEach(track => track.stop()); return; }
      this.microphone = media;
      const peer = new RTCPeerConnection(); this.peer = peer;
      const audio = new Audio(); audio.autoplay = true; this.audio = audio;
      peer.ontrack = ({ streams, track }) => {
        if (epoch !== this.epoch) return;
        audio.srcObject = streams[0] ?? new MediaStream([track]);
        void audio.play().catch(() => this.status("Audio playback blocked. End the session and try again."));
      };
      media.getTracks().forEach(track => {
        peer.addTrack(track, media);
        track.addEventListener("ended", () => { if (epoch === this.epoch) { this.close(); this.status("Microphone disconnected."); } }, { once: true });
      });
      peer.onconnectionstatechange = () => {
        if (epoch !== this.epoch) return;
        if (peer.connectionState === "connected") this.status("Hosted voice connected");
        if (["failed", "disconnected"].includes(peer.connectionState)) { this.close(); this.status("Hosted voice disconnected."); }
      };
      this.channel = peer.createDataChannel("oai-events");
      this.channel.onmessage = ({ data }) => {
        if (epoch !== this.epoch) return;
        try {
          const event = JSON.parse(data);
          if (["input_audio_buffer.speech_started", "input_audio_buffer.speech_stopped", "output_audio_buffer.started", "output_audio_buffer.stopped", "response.done"].includes(event.type)) traceVoice(`hosted.${event.type}`, epoch);
          if (event.type === "error") this.status("Hosted provider reported an error. End the session and inspect model configuration.");
        } catch { /* Ignore malformed optional telemetry. */ }
      };
      await peer.setLocalDescription(await peer.createOffer());
      if (peer.iceGatheringState !== "complete") await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => { cleanup(); reject(new Error("ICE gathering timed out")); }, 10000);
        const check = () => { if (peer.iceGatheringState === "complete") { cleanup(); resolve(); } };
        const cleanup = () => { clearTimeout(timeout); peer.removeEventListener("icegatheringstatechange", check); };
        peer.addEventListener("icegatheringstatechange", check); check();
      });
      if (epoch !== this.epoch) return;
      this.status("Connecting hosted voice…");
      const response = await fetch("/api/voice-comparison", { method: "POST", headers: { "Content-Type": "application/sdp" },
        body: peer.localDescription!.sdp, signal: AbortSignal.any([this.abort!.signal, AbortSignal.timeout(25000)]) });
      if (!response.ok) throw new Error(await response.text());
      if (epoch !== this.epoch) return;
      await peer.setRemoteDescription({ type: "answer", sdp: await response.text() });
      this.lifetime = setTimeout(() => { this.close(); this.status("Two-minute comparison limit reached."); }, 120000);
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.close(); this.status(error instanceof Error ? error.message : "Hosted connection failed");
    }
  }
  interrupt() {
    this.audio?.pause();
    if (this.channel?.readyState === "open") {
      this.channel.send(JSON.stringify({ type: "response.cancel" }));
      this.channel.send(JSON.stringify({ type: "output_audio_buffer.clear" }));
    }
    void this.audio?.play().catch(() => undefined);
  }
  close() {
    ++this.epoch; this.abort?.abort(); this.abort = null;
    if (this.lifetime) clearTimeout(this.lifetime); this.lifetime = null;
    this.channel?.close(); this.channel = null;
    this.peer?.close(); this.peer = null;
    this.microphone?.getTracks().forEach(track => track.stop()); this.microphone = null;
    this.audio?.pause(); if (this.audio) this.audio.srcObject = null; this.audio = null;
  }
}
