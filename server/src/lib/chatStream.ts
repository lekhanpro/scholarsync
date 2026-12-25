import type { ServerResponse } from "http";
import type { ChatStream } from "../services/ragService.js";

/** Writes a chat answer as server-sent events, ending with its sources. */
export async function writeChatStream(res: ServerResponse, chat: ChatStream): Promise<void> {
  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");

  try {
    for await (const token of chat.stream) {
      // Leaving the loop also cancels the upstream request.
      if (res.destroyed) return;
      send({ token });
    }
    send({ done: true, sources: chat.sources, model: chat.model });
  } catch (error) {
    console.error(`[Chat] Stream failed: ${(error as Error).message}`);
    send({ error: "The answer was interrupted" });
  }
  res.end();
}
