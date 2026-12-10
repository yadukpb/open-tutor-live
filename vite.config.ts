import { execFile } from "node:child_process";
import { defineConfig, loadEnv, type Connect } from "vite";

import { voiceChatVideo } from "./server/voice-chat-video.ts";
import { replyVideo } from "./server/reply-video.ts";
import { realtimeComparison } from "./server/realtime.ts";

const localSpeech: Connect.NextHandleFunction = async (
  request,
  response,
  next,
) => {
  if (request.url?.split("?")[0] !== "/api/local-speech") return next();
  if (request.headers["sec-fetch-site"] === "cross-site") {
    response.writeHead(403).end();
    return;
  }
  if (request.method !== "POST") {
    response.writeHead(405).end();
    return;
  }

  let text = "";
  try {
    request.setEncoding("utf8");
    for await (const chunk of request) {
      text += chunk;
      if (text.length > 1800) {
        response.writeHead(413).end();
        return;
      }
    }
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (!text.trim()) {
    response.writeHead(400).end();
    return;
  }

  const controller = new AbortController();
  response.once("close", () => controller.abort());
  execFile(
    "espeak",
    ["--stdout", "-s", "150", "-v", "en-us", "--", text],
    {
      encoding: "buffer",
      timeout: 8000,
      maxBuffer: 8 * 1024 * 1024,
      signal: controller.signal,
    },
    (error, wav) => {
      if (response.destroyed) return;
      if (error || wav.length < 44) {
        response.writeHead(503).end();
        return;
      }
      // eSpeak cannot backfill the WAV sizes when stdout is a pipe.
      wav.writeUInt32LE(wav.length - 8, 4);
      wav.writeUInt32LE(wav.length - 44, 40);
      response
        .writeHead(200, {
          "Content-Type": "audio/wav",
          "Cache-Control": "no-store",
        })
        .end(wav);
    },
  );
};

export default defineConfig(({ mode }) => {
  const env = {
    ...loadEnv(mode, process.cwd(), ["TUTOR_", "AMPIXA_TH_"]),
    ...loadEnv(mode, process.cwd(), ""),
  };
  const video = replyVideo(env);
  const chatVideo = voiceChatVideo(env);
  const realtime = realtimeComparison(env);
  return {
    define: {
      "import.meta.env.VITE_REPLY_VIDEO": JSON.stringify(
        Boolean(env.TUTOR_PYTHON && env.TUTOR_PIPER_MODEL),
      ),
    },
    plugins: [
      {
        name: "open-tutor-local-speech",
        configureServer(server) {
          server.middlewares.use(realtime);
          server.middlewares.use(chatVideo);
          server.middlewares.use(video);
          server.middlewares.use(localSpeech);
        },
        configurePreviewServer(server) {
          server.middlewares.use(realtime);
          server.middlewares.use(chatVideo);
          server.middlewares.use(video);
          server.middlewares.use(localSpeech);
        },
      },
    ],
    worker: { format: "es" },
    server: {
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
      },
    },
    preview: {
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
      },
    },
  };
});
