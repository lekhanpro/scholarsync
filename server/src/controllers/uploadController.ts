import { Response } from "express";
import {
  ingestPdf,
  listDocuments,
  deleteDocument,
  getSignedDocumentUrl,
} from "../services/ragService.js";
import { trackEvent } from "../services/analytics.js";
import { parseDocumentId } from "../lib/validation.js";
import type { AuthenticatedRequest } from "../middleware/auth.js";

export async function uploadPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.id;
  const document = await ingestPdf(userId, req.file);

  trackEvent(userId, "document_uploaded", {
    document_id: document.id,
    file_name: document.original_name,
    file_size: req.file?.size,
  });

  res.status(201).json({ message: "Document processed successfully", document });
}

export async function getDocuments(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ documents: await listDocuments(req.user!.id) });
}

export async function removeDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.id;
  const id = parseDocumentId(req.params.id);
  await deleteDocument(userId, id);
  trackEvent(userId, "document_deleted", { document_id: id });
  res.json({ message: "Document deleted successfully" });
}

export async function getDocumentSignedUrl(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const url = await getSignedDocumentUrl(req.user!.id, parseDocumentId(req.params.id));
  res.json({ url });
}
