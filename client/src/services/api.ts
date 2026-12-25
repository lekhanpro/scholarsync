import type { ChatMessage, Document, Source } from "../types";
import { supabase } from "../lib/supabase";

const isGitHubPages = window.location.hostname.endsWith("github.io");
const API_BASE =
  import.meta.env.VITE_API_BASE ||
  (isGitHubPages ? "https://scholarsync-dun.vercel.app/api" : "/api");

type HistoryMessage = Pick<ChatMessage, "role" | "content">;

/** Calls the API as the signed-in user and turns failures into readable errors. */
async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers }).catch(() => {
    throw new Error("Could not reach the server. Check your connection and try again.");
  });
  if (response.ok) return response;

  const body = await response.json().catch(() => null);
  if (typeof body?.error === "string") throw new Error(body.error);
  // Hosts such as Vercel refuse large bodies before the API sees them.
  if (response.status === 413) throw new Error("This file is too large for the server");
  throw new Error(`The server could not complete the request (${response.status})`);
}

export async function uploadPDF(file: File): Promise<{ document: Document }> {
  const formData = new FormData();
  formData.append("pdf", file);
  return (await request("/upload", { method: "POST", body: formData })).json();
}

export async function getDocuments(): Promise<Document[]> {
  return (await (await request("/documents")).json()).documents;
}

export async function deleteDocument(id: string): Promise<void> {
  await request(`/documents/${id}`, { method: "DELETE" });
}

export async function getDocumentUrl(id: string): Promise<string> {
  return (await (await request(`/documents/${id}/url`)).json()).url;
}

export async function sendChatMessageStream(
  query: string,
  documentIds: string[] | undefined,
  conversationHistory: HistoryMessage[],
  onToken: (token: string) => void,
  onDone: (data: { sources: Source[]; model: string }) => void
) {
  const response = await request("/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, documentIds, conversationHistory }),
  });

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf("\n\n")) !== -1) {
      const event = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      if (!event.startsWith("data:")) continue;
      const data = JSON.parse(event.slice("data:".length));
      if (data.error) throw new Error(data.error);
      if (data.token) onToken(data.token);
      if (data.done) {
        onDone({ sources: data.sources, model: data.model });
        return;
      }
    }
  }

  throw new Error("The answer was cut off before it finished");
}
