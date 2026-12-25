import { authenticated } from "../server/src/serverless.js";
import { parseChatRequest } from "../server/src/lib/validation.js";
import { ragChat } from "../server/src/services/ragService.js";

export default authenticated("POST", async (req, res, user) => {
  res.json(await ragChat(user.id, parseChatRequest(req.body)));
});
