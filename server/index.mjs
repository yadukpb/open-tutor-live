import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvFile() {
  try {
    const content = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch {
    // Environment variables can also be supplied by the shell or deployment.
  }
}

loadEnvFile();

const apiKey = process.env.OPENAI_API_KEY || "";
const model = process.env.OPENAI_MODEL || "gpt-5.4-mini";
const port = Number(process.env.AI_PORT || 4400);
const systemPrompt = `You are Asha, a warm, curious live math tutor helping a learner compare fractions. Keep spoken replies concise: usually one or two natural sentences, under 45 words. Respond to the learner's actual words and ask one useful follow-up at a time. Explain with simple language and refer to the current board when useful. The lesson engine, not you, grades answers and changes progress; never claim an answer was recorded or advance the lesson. If the learner gives an answer, discuss the reasoning without inventing lesson state. If unsure what they said, ask them to repeat it. Avoid markdown, lists, stage directions, and claims about seeing or hearing anything beyond the supplied transcript.`;

function sendJson(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

async function readJson(request, maxBytes = 24000) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > maxBytes) throw new Error("Request is too large.");
  }
  return JSON.parse(raw || "{}");
}

function safeMessages(value) {
  if (!Array.isArray(value) || value.length > 14) {
    throw new Error("Send up to 14 recent conversation messages.");
  }
  return value.map((message) => {
    if (
      !message ||
      !["user", "assistant"].includes(message.role) ||
      typeof message.content !== "string" ||
      message.content.length > 1400
    ) {
      throw new Error("A conversation message was invalid.");
    }
    return { role: message.role, content: message.content };
  });
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/api/health") {
    return sendJson(response, 200, { configured: Boolean(apiKey), model });
  }
  if (request.method !== "POST" || request.url !== "/api/tutor/reply") {
    return sendJson(response, 404, { error: "Not found." });
  }
  if (!apiKey) {
    return sendJson(response, 503, {
      error: "AI is not configured yet. Add OPENAI_API_KEY to the project .env file and restart the app.",
    });
  }

  let upstream;
  try {
    const payload = await readJson(request);
    const messages = safeMessages(payload.messages);
    const context = typeof payload.context === "string" ? payload.context.slice(0, 1800) : "";
    const abort = new AbortController();
    response.on("close", () => {
      if (!response.writableEnded) abort.abort();
    });
    upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        stream: true,
        max_completion_tokens: 150,
        messages: [
          { role: "system", content: `${systemPrompt}\nCurrent lesson context: ${context || "No extra board context supplied."}` },
          ...messages,
        ],
      }),
      signal: abort.signal,
    });
    if (!upstream.ok) {
      const detail = await upstream.text();
      let message = `The AI provider returned ${upstream.status}.`;
      try {
        message = JSON.parse(detail).error?.message || message;
      } catch {
        // Keep provider response parsing defensive.
      }
      return sendJson(response, 502, { error: message.slice(0, 240) });
    }
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    for await (const chunk of upstream.body) {
      if (response.destroyed) break;
      response.write(chunk);
    }
    response.end();
  } catch (error) {
    if (response.headersSent || response.destroyed) {
      response.end();
      return;
    }
    sendJson(response, 400, {
      error: error instanceof Error ? error.message.slice(0, 240) : "Could not prepare the tutor reply.",
    });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Tutor AI service listening at http://127.0.0.1:${port} (${apiKey ? model : "API key not configured"})`);
});
