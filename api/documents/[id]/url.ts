import { authenticated } from "../../../server/src/serverless.js";
import { parseDocumentId } from "../../../server/src/lib/validation.js";
import { getSignedDocumentUrl } from "../../../server/src/services/ragService.js";

export default authenticated("GET", async (req, res, user) => {
  res.json({ url: await getSignedDocumentUrl(user.id, parseDocumentId(req.query.id)) });
});
