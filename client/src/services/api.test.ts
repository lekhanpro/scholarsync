import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: "token" } } }) },
  },
}));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("window", { location: { hostname: "localhost" } });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.clearAllMocks());

function streamOf(...chunks: Array<string | Uint8Array>) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
        }
        controller.close();
      },
    })
  );
}

async function ask(response: Response) {
  fetchMock.mockResolvedValue(response);
  const { sendChatMessageStream } = await import("./api");
  const tokens: string[] = [];
  const onDone = vi.fn();
  const result = sendChatMessageStream("q", undefined, [], (token) => tokens.push(token), onDone);
  return { result, tokens, onDone };
}

test("rebuilds events that are split across network chunks", async () => {
  const bytes = new TextEncoder().encode('data: {"token":"café"}\n\ndata: {"done":true,"sources":[],"model":"m"}\n\n');
  // Cuts inside the two-byte "é" and inside the second event.
  const { result, tokens, onDone } = await ask(
    streamOf(bytes.slice(0, 19), bytes.slice(19, 40), bytes.slice(40))
  );
  await result;
  expect(tokens).toEqual(["café"]);
  expect(onDone).toHaveBeenCalledWith({ sources: [], model: "m" });
  expect(fetchMock.mock.calls[0][0]).toBe("/api/chat/stream");
  expect(fetchMock.mock.calls[0][1].headers.get("Authorization")).toBe("Bearer token");
});

test("an error event or a cut-off stream rejects instead of ending silently", async () => {
  const failed = await ask(streamOf('data: {"token":"a"}\n\ndata: {"error":"interrupted"}\n\n'));
  await expect(failed.result).rejects.toThrow("interrupted");
  const cutOff = await ask(streamOf('data: {"token":"a"}\n\n'));
  await expect(cutOff.result).rejects.toThrow("cut off");
});

test("shows the API's message, or a readable one when the host answers instead", async () => {
  const limited = await ask(Response.json({ error: "Document limit reached" }, { status: 429 }));
  await expect(limited.result).rejects.toThrow("Document limit reached");
  const tooLarge = await ask(new Response("FUNCTION_PAYLOAD_TOO_LARGE", { status: 413 }));
  await expect(tooLarge.result).rejects.toThrow("too large");
});
