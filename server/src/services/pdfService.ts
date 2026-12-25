import { createRequire } from "module";
import os from "os";
import path from "path";
import { createCanvas } from "@napi-rs/canvas";
import { createWorker } from "tesseract.js";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { HttpError } from "../lib/httpError.js";

export interface PageContent {
  pageNumber: number;
  text: string;
  extractionMethod?: "text" | "ocr";
}

export interface ParsedPDF {
  pages: PageContent[];
  totalPages: number;
  extractionMethod: "text" | "ocr";
}

const OCR_ENABLED = (process.env.OCR_ENABLED || "true").toLowerCase() !== "false";
const OCR_LANG = process.env.OCR_LANG || "eng";
const OCR_SCALE = 1.6;
const MAX_PAGES = 500;
const MIN_PAGE_CHARS = 20;

async function openPdf(buffer: Buffer): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Loading the worker module here lets bundlers find it; pdf.js would
  // otherwise import it from a path computed at run time.
  // @ts-expect-error pdfjs-dist ships no types for its worker module
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");

  const entry = createRequire(import.meta.url).resolve("pdfjs-dist/legacy/build/pdf.mjs");
  const assets = path.resolve(path.dirname(entry), "../..");
  try {
    return await pdfjs.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: `${assets}/cmaps/`,
      standardFontDataUrl: `${assets}/standard_fonts/`,
      wasmUrl: `${assets}/wasm/`,
      verbosity: pdfjs.VerbosityLevel.ERRORS,
    }).promise;
  } catch (error) {
    if ((error as Error).name === "PasswordException") {
      throw new HttpError(422, "This PDF is password protected");
    }
    console.warn(`[PDF] Could not open file: ${(error as Error).message}`);
    throw new HttpError(422, "This PDF is damaged or could not be read");
  }
}

async function extractText(pdf: PDFDocumentProxy, pageCount: number): Promise<PageContent[]> {
  const pages: PageContent[] = [];

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const { items } = await page.getTextContent();
    const raw = items
      .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
      .join("");
    pages.push({ pageNumber, text: normalizeExtractedText(raw), extractionMethod: "text" });
    page.cleanup();
  }

  return pages.filter((page) => page.text.length > MIN_PAGE_CHARS);
}

async function extractTextWithOCR(
  pdf: PDFDocumentProxy,
  pageCount: number
): Promise<PageContent[]> {
  const pages: PageContent[] = [];
  const worker = await createWorker(OCR_LANG, undefined, { cachePath: os.tmpdir() });

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: OCR_SCALE });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvas: canvas as any, viewport }).promise;

      const { data } = await worker.recognize(canvas.toBuffer("image/png"));
      const text = normalizeExtractedText(data.text || "");
      if (text) pages.push({ pageNumber, text, extractionMethod: "ocr" });
      page.cleanup();
    }
  } finally {
    await worker.terminate();
  }

  return pages;
}

export async function parsePDFBuffer(buffer: Buffer): Promise<ParsedPDF> {
  const pdf = await openPdf(buffer);

  try {
    const totalPages = pdf.numPages;
    const pageCount = Math.min(totalPages, MAX_PAGES);
    const pages = await extractText(pdf, pageCount);
    if (pages.length > 0) return { pages, totalPages, extractionMethod: "text" };

    if (!OCR_ENABLED) {
      throw new HttpError(422, "This PDF is scanned and has no text that can be read");
    }
    return {
      pages: await extractTextWithOCR(pdf, pageCount),
      totalPages,
      extractionMethod: "ocr",
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

function normalizeExtractedText(text: string): string {
  return (
    text
      // PostgreSQL rejects NUL characters, which some PDF fonts produce.
      .replace(/\0/g, "")
      .replace(/\r/g, "\n")
      .replace(/[\t\f\v]+/g, " ")
      .replace(/[ ]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]+\n/g, "\n")
      .trim()
  );
}
