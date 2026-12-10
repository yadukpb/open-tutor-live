import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Connect } from "vite";

const path = "/api/voice-chat-video";

export function voiceChatVideo(
  env: Record<string, string>,
): Connect.NextHandleFunction {
  const tickets = new Map<string, { text: string; expires: number }>();
  let active = 0;
  return async (req, res, next) => {
    const url = req.url?.split("?")[0];
    if (url !== path && !url?.startsWith(path + "/")) return next();
    if (req.headers["sec-fetch-site"] === "cross-site")
      return res.writeHead(403).end();
    if (!env.TUTOR_PYTHON || !env.TUTOR_PIPER_MODEL)
      return res.writeHead(503).end();
    for (const [id, ticket] of tickets) {
      if (ticket.expires <= Date.now()) tickets.delete(id);
    }
    if (req.method === "POST" && url === path) {
      let text = "";
      try {
        req.setEncoding("utf8");
        for await (const chunk of req) {
          text += chunk;
          if (text.length > 1800) return res.writeHead(413).end();
        }
      } catch {
        return res.writeHead(400).end();
      }
      if (!text.trim()) return res.writeHead(400).end();
      if (tickets.size >= 16) return res.writeHead(429).end();
      const id = randomUUID();
      tickets.set(id, { text: text.trim(), expires: Date.now() + 60_000 });
      return res
        .writeHead(201, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify({ src: path + "/" + id }));
    }
    if (req.method !== "GET") return res.writeHead(405).end();
    const id = url.slice(path.length + 1);
    const ticket = tickets.get(id);
    if (!ticket) return res.writeHead(404).end();
    tickets.delete(id);
    if (active >= 2) return res.writeHead(503).end();
    active++;
    const worker = spawn(env.TUTOR_PYTHON, ["scripts/stream-reply.py"], {
      env: { ...process.env, ...env, OPENBLAS_NUM_THREADS: "1" },
      stdio: ["pipe", "pipe", "inherit"],
    });
    const timeout = setTimeout(() => {
      worker.kill("SIGKILL");
      res.destroy();
    }, 60_000);
    res.writeHead(200, {
      "Content-Type": "video/mp4",
      "Cache-Control": "no-store",
    });
    worker.stdout.pipe(res, { end: false });
    worker.stdin.on("error", () => {});
    worker.stdin.end(ticket.text);
    worker.on("error", () => res.destroy());
    worker.on("close", (code) => {
      clearTimeout(timeout);
      active--;
      if (code === 0) res.end();
      else res.destroy();
    });
    res.on("close", () => {
      clearTimeout(timeout);
      if (!worker.killed) worker.kill();
    });
  };
}
