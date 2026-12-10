import type { Connect } from "vite";

/** Local evaluation endpoint. Deliberately refuses non-loopback access; deploy behind auth separately. */
export function realtimeComparison(env: Record<string, string>, requestProvider: typeof fetch = fetch): Connect.NextHandleFunction {
  let active = false;
  let lastStart = 0;
  return async (req, res, next) => {
    if (req.url?.split("?")[0] !== "/api/voice-comparison") return next();
    res.setHeader("Cache-Control", "no-store");
    const remote = req.socket.remoteAddress;
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote ?? "")) return res.writeHead(403).end();
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(req.headers.host ?? "")) return res.writeHead(403).end();
    const model = env.TUTOR_REALTIME_MODEL || "gpt-realtime-2.1";
    if (req.method === "GET") return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ configured: Boolean(env.OPENAI_API_KEY), model }));
    if (req.method !== "POST") return res.writeHead(405).end();
    if (req.headers.origin !== `http://${req.headers.host}` && req.headers.origin !== `https://${req.headers.host}`)
      return res.writeHead(403).end();
    if (!env.OPENAI_API_KEY) return res.writeHead(503).end("Set OPENAI_API_KEY on the server to enable hosted comparison.");
    if (active || Date.now() - lastStart < 10000) return res.writeHead(429).end();
    let offer = "";
    let acquired = false;
    try {
      for await (const chunk of req) {
        offer += chunk;
        if (offer.length > 64000) return res.writeHead(413).end();
      }
      if (!offer.startsWith("v=0")) return res.writeHead(400).end("Invalid SDP offer");
      if (active || Date.now() - lastStart < 10000) return res.writeHead(429).end();
      active = true; acquired = true; lastStart = Date.now();
      const controller = new AbortController();
      const close = () => controller.abort();
      res.once("close", close);
      try {
        const form = new FormData();
        form.set("sdp", offer);
        form.set("session", JSON.stringify({ type: "realtime", model,
          instructions: "You are Asha, a concise math tutor in a voice evaluation. Listen patiently. Explain fractions briefly and accurately. This is an isolated comparison session: you cannot grade, save progress, or change a whiteboard. Do not claim those actions.",
          audio: { input: { turn_detection: { type: "semantic_vad", eagerness: "medium", create_response: true, interrupt_response: true } }, output: { voice: "marin" } },
          max_output_tokens: 160,
        }));
        const response = await requestProvider("https://api.openai.com/v1/realtime/calls", {
          method: "POST", headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: form,
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        });
        if (!response.ok) {
          if (!res.destroyed) res.writeHead(502).end(`Hosted session failed (${response.status}). Check server model access and billing.`);
          return;
        }
        const answer = await response.text();
        if (!res.destroyed) res.writeHead(200, { "Content-Type": "application/sdp" }).end(answer);
      } finally { res.removeListener("close", close); }
    } catch {
      if (!res.destroyed && !res.headersSent) res.writeHead(502).end("Could not establish hosted voice session.");
    } finally { if (acquired) active = false; }
  };
}
