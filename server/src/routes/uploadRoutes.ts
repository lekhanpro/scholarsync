import { Router } from "express";
import { uploadPDF, getDocuments, removeDocument, getDocumentSignedUrl } from "../controllers/uploadController.js";
import { pdfUpload } from "../lib/pdfUpload.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/upload", requireAuth, pdfUpload, uploadPDF);
router.get("/documents", requireAuth, getDocuments);
router.get("/documents/:id/url", requireAuth, getDocumentSignedUrl);
router.delete("/documents/:id", requireAuth, removeDocument);

export default router;
