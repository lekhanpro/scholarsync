import { authenticated } from "../server/src/serverless.js";
import { parseChatRequest } from "../server/src/lib/validation.js";
import { writeChatStream } from "../server/src/lib/chatStream.js";
import { ragChatStream } from "../server/src/services/ragService.js";

// Also served at /api/chat/stream, the path the web client uses (see vercel.json).
export default authenticated("POST", async (req, res, user) => {
  await writeChatStream(res, await ragChatStream(user.id, parseChatRequest(req.body)));
});
