import { Response } from "express";
import { ragChat, ragChatStream } from "../services/ragService.js";
import { trackEvent } from "../services/analytics.js";
import { parseChatRequest, type ChatRequest } from "../lib/validation.js";
import { writeChatStream } from "../lib/chatStream.js";
import type { AuthenticatedRequest } from "../middleware/auth.js";

function trackQuery(userId: string, request: ChatRequest) {
  trackEvent(userId, "chat_query", {
    query_length: request.query.length,
    document_ids: request.documentIds?.length || 0,
  });
}

export async function chat(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.id;
  const request = parseChatRequest(req.body);
  const response = await ragChat(userId, request);
  trackQuery(userId, request);
  res.json(response);
}

export async function chatStream(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.id;
  const request = parseChatRequest(req.body);
  const answer = await ragChatStream(userId, request);
  trackQuery(userId, request);
  await writeChatStream(res, answer);
}
