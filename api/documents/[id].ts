import { authenticated } from "../../server/src/serverless.js";
import { parseDocumentId } from "../../server/src/lib/validation.js";
import { deleteDocument } from "../../server/src/services/ragService.js";

export default authenticated("DELETE", async (req, res, user) => {
  await deleteDocument(user.id, parseDocumentId(req.query.id));
  res.json({ message: "Document deleted successfully" });
});
