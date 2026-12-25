import { HttpError } from "./httpError.js";
import type { ConversationMessage } from "../services/retrievalService.js";

const MAX_QUERY_CHARS = 5000;
const MAX_DOCUMENT_IDS = 500;
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_CHARS = 8000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ChatRequest {
  query: string;
  documentIds?: string[];
  conversationHistory: ConversationMessage[];
}

export function parseDocumentId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new HttpError(400, "A valid document ID is required");
  }
  return value;
}

export function parseChatRequest(body: unknown): ChatRequest {
  const { query, documentIds, conversationHistory } = (
    body && typeof body === "object" ? body : {}
  ) as Record<string, unknown>;

  if (typeof query !== "string" || !query.trim()) {
    throw new HttpError(400, "Query is required");
  }
  if (query.length > MAX_QUERY_CHARS) {
    throw new HttpError(400, `Query must be at most ${MAX_QUERY_CHARS} characters`);
  }

  return {
    query: query.trim(),
    documentIds: parseDocumentIds(documentIds),
    conversationHistory: parseHistory(conversationHistory),
  };
}

/** No selection (missing, null or empty) means "search every document". */
function parseDocumentIds(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.length > MAX_DOCUMENT_IDS) {
    throw new HttpError(400, `documentIds must be an array of at most ${MAX_DOCUMENT_IDS} IDs`);
  }
  return value.length > 0 ? value.map(parseDocumentId) : undefined;
}

function parseHistory(value: unknown): ConversationMessage[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new HttpError(400, "conversationHistory must be an array");
  }

  return value
    .slice(-MAX_HISTORY_MESSAGES)
    .map((message) => {
      const { role, content } = (message ?? {}) as Record<string, unknown>;
      if ((role !== "user" && role !== "assistant") || typeof content !== "string") {
        throw new HttpError(
          400,
          "Each conversationHistory entry needs a role (user or assistant) and text content"
        );
      }
      return { role, content: content.slice(0, MAX_HISTORY_CHARS) } as ConversationMessage;
    })
    .filter((message) => message.content.trim().length > 0);
}
