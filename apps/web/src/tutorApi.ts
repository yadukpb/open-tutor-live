export interface TutorMessage {
  role: "user" | "assistant";
  content: string;
}

export async function* streamTutorReply(
  messages: TutorMessage[],
  context: string,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const response = await fetch("/api/tutor/reply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, context }),
    signal,
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(detail.error || `Tutor AI request failed (${response.status}).`);
  }
  if (!response.body) throw new Error("This browser cannot stream the tutor reply.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || "";
    for (const event of events) {
      const data = event
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");
      if (!data || data === "[DONE]") continue;
      let parsed: {
        choices?: { delta?: { content?: string | null } }[];
        error?: { message?: string };
      };
      try {
        parsed = JSON.parse(data);
      } catch {
        continue;
      }
      if (parsed.error?.message) throw new Error(parsed.error.message);
      const text = parsed.choices?.[0]?.delta?.content;
      if (text) yield text;
    }
    if (done) break;
  }
  await reader.cancel().catch(() => undefined);
}
