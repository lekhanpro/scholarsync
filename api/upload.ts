import { authenticated } from "../server/src/serverless.js";
import { pdfUpload } from "../server/src/lib/pdfUpload.js";
import { ingestPdf } from "../server/src/services/ragService.js";

// Leave the multipart body unread so that multer can parse it.
export const config = {
  api: {
    bodyParser: false,
  },
};

export default authenticated("POST", async (req, res, user) => {
  await new Promise<void>((resolve, reject) => {
    pdfUpload(req as any, res as any, (error: unknown) => (error ? reject(error) : resolve()));
  });
  const document = await ingestPdf(user.id, (req as any).file);
  res.status(201).json({ message: "Document processed successfully", document });
});
