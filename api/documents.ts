import { authenticated } from "../server/src/serverless.js";
import { listDocuments } from "../server/src/services/ragService.js";

export default authenticated("GET", async (_req, res, user) => {
  res.json({ documents: await listDocuments(user.id) });
});
