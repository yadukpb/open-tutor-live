import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Connect } from "vite";

export function replyVideo(
  env: Record<string, string>,
): Connect.NextHandleFunction {
  const cache = new Map<string, Buffer>();
  let active = 0;
  return async (request, response, next) => {
    if (request.url !== "/api/reply-video") return next();
    if (request.headers["sec-fetch-site"] === "cross-site")
      return response.writeHead(403).end();
    if (!env.TUTOR_PYTHON || !env.TUTOR_PIPER_MODEL)
      return response.writeHead(503).end();
    if (request.method !== "POST") return response.writeHead(405).end();
    let text = "";
    let directory: string | undefined;
    let rendering = false;
    const controller = new AbortController();
    response.once("close", () => controller.abort());
    try {
      request.setEncoding("utf8");
      for await (const chunk of request) {
        text += chunk;
        if (text.length > 1800) return response.writeHead(413).end();
      }
      text = text.trim();
      if (!text) return response.writeHead(400).end();
      const requestedExpression = request.headers["x-tutor-expression"];
      const expression = ["encouraging", "curious", "reassuring"].includes(
        Array.isArray(requestedExpression)
          ? requestedExpression[0]
          : (requestedExpression ?? ""),
      )
        ? (Array.isArray(requestedExpression)
            ? requestedExpression[0]
            : requestedExpression)!
        : "explaining";
      const key = JSON.stringify([text, expression]);
      let movie = cache.get(key);
      if (!movie) {
        if (active >= 1) return response.writeHead(503).end();
        active++;
        rendering = true;
        directory = await mkdtemp(join(tmpdir(), "asha-reply-"));
        const output = join(directory, "reply.mp4");
        if (controller.signal.aborted) return;
        await new Promise<void>((resolve, reject) => {
          const child = spawn(
            env.TUTOR_PYTHON,
            ["scripts/render-reply.py", output, expression],
            {
              env: { ...process.env, ...env },
              signal: controller.signal,
              timeout: 30 * 60 * 1000,
              stdio: ["pipe", "ignore", "inherit"],
            },
          );
          child.once("error", reject);
          child.once("close", (code) =>
            code === 0 ? resolve() : reject(new Error("Render failed")),
          );
          child.stdin.on("error", reject);
          child.stdin.end(text);
        });
        movie = await readFile(output);
        if (movie.length < 8 * 1024 * 1024) {
          if (cache.size >= 4) cache.delete(cache.keys().next().value!);
          cache.set(key, movie);
        }
      }
      response
        .writeHead(200, {
          "Content-Type": "video/mp4",
          "Cache-Control": "no-store",
        })
        .end(movie);
    } catch {
      if (!response.destroyed) response.writeHead(503).end();
    } finally {
      if (rendering) active--;
      if (directory) await rm(directory, { recursive: true, force: true });
    }
  };
}
