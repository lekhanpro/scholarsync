import multer from "multer";
import { HttpError } from "./httpError.js";

export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** Parses one PDF from the multipart field "pdf" into memory. */
export const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  // Browsers send UTF-8 file names; the default (latin1) garbles accents.
  defParamCharset: "utf8",
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new HttpError(400, "Only PDF files are allowed"));
  },
}).single("pdf");
