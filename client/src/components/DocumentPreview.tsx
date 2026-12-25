import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface DocumentPreviewProps {
  url: string;
  initialPage?: number;
  onClose: () => void;
}

export default function DocumentPreview({ url, initialPage = 1, onClose }: DocumentPreviewProps) {
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(initialPage);
  const [width, setWidth] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.min(900, entry.contentRect.width)));
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  const goTo = (next: number) => setPage(Math.min(Math.max(1, next), numPages || 1));

  return (
    <div role="dialog" aria-modal="true" aria-label="Document preview"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl bg-[#0c0d12] rounded-3xl border border-white/10 overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              aria-label="Previous page"
              disabled={page <= 1}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40"
              onClick={() => goTo(page - 1)}
            >
              <ChevronLeft className="w-4 h-4 text-white/60" />
            </button>
            <label className="text-xs text-white/60">
              Page
              <input
                inputMode="numeric"
                className="ml-2 w-14 bg-white/5 rounded-lg px-2 py-1 text-white/80 text-xs outline-none border border-white/10 focus:border-violet-500/40"
                value={page}
                onChange={(e) => goTo(parseInt(e.target.value, 10) || 1)}
              />
              <span className="ml-2">/ {numPages || "-"}</span>
            </label>
            <button
              aria-label="Next page"
              disabled={page >= numPages}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40"
              onClick={() => goTo(page + 1)}
            >
              <ChevronRight className="w-4 h-4 text-white/60" />
            </button>
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close preview" className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5 text-white/60" />
          </button>
        </div>
        <div className="p-3 sm:p-6 overflow-auto max-h-[80vh]">
          <div ref={bodyRef}>
            <Document
              file={url}
              onLoadSuccess={(doc) => {
                setNumPages(doc.numPages);
                setPage((current) => Math.min(current, doc.numPages));
              }}
              loading={<p className="text-white/60 text-sm">Loading document...</p>}
              error={<p className="text-red-300 text-sm">This document could not be opened.</p>}
            >
              {width > 0 && <Page pageNumber={page} width={width} />}
            </Document>
          </div>
        </div>
      </div>
    </div>
  );
}
