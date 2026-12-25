import { lazy, Suspense, useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, Trash2, ChevronLeft, ChevronRight, Sparkles, BookOpen } from "lucide-react";
import { useChat } from "../hooks/useChat";
import { useFileUpload } from "../hooks/useFileUpload";
import FileUpload from "../components/FileUpload";
import ChatMessage from "../components/ChatMessage";
import LoadingDots from "../components/LoadingDots";
import { capture } from "../lib/posthog";
import type { Source } from "../types";

const DocumentPreview = lazy(() => import("../components/DocumentPreview"));

export default function Dashboard() {
  const { messages, isLoading, send, clearChat } = useChat();
  const { documents, uploading, errors, loadError, reportError, upload, removeDocument, fetchDocuments, getDocumentUrl } = useFileUpload();
  const [input, setInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState<number>(1);
  const [filter, setFilter] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { fetchDocuments(); }, [fetchDocuments]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, isLoading]);

  const readyCount = documents.filter((d) => d.status === "ready").length;
  const selectedIds = documents
    .filter((d) => d.status === "ready" && !excludedIds.includes(d.id))
    .map((d) => d.id);
  const nothingSelected = readyCount > 0 && selectedIds.length === 0;
  const canSend = Boolean(input.trim()) && !isLoading && !nothingSelected;

  const handleSend = () => {
    if (!canSend) return;
    send(input.trim(), selectedIds.length > 0 ? selectedIds : undefined);
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 150) + "px";
  };

  const filteredDocuments = documents.filter((d) =>
    d.original_name.toLowerCase().includes(filter.toLowerCase())
  );

  const handleToggleSelect = (id: string) => {
    setExcludedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handlePreview = async (id: string, page = 1) => {
    try {
      const url = await getDocumentUrl(id);
      setPreviewPage(page);
      setPreviewUrl(url);
      capture("document_preview", { document_id: id, page });
    } catch (err: any) {
      reportError(documents.find((d) => d.id === id)?.original_name ?? "Preview", err.message);
      setSidebarOpen(true);
    }
  };
  const closePreview = useCallback(() => setPreviewUrl(null), []);

  const handleOpenSource = (source: Source) => {
    const doc = documents.find((d) =>
      source.document_id ? d.id === source.document_id : d.original_name === source.filename
    );
    if (doc) handlePreview(doc.id, source.page_number);
  };

  return (
    <div className="h-dvh flex pt-[88px]">
      <AnimatePresence mode="wait">
        {sidebarOpen && (
          <motion.aside initial={{ width: 0, opacity: 0 }} animate={{ width: 360, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }} transition={{ duration: 0.3, ease: "easeInOut" }}
            className="absolute inset-y-0 left-0 z-20 max-w-full pt-[88px] bg-[#0b0820] md:static md:pt-0 md:bg-transparent border-r border-white/5 overflow-hidden flex-shrink-0">
            <div className="w-[360px] max-w-[100vw] h-full flex flex-col p-5">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-violet-400" /> Documents
                  {readyCount > 0 && <span className="text-xs font-mono text-violet-400/60 bg-violet-500/10 px-2 py-0.5 rounded-lg">{readyCount}</span>}
                </h2>
                <button onClick={() => setSidebarOpen(false)} aria-label="Hide documents" className="p-1.5 rounded-lg hover:bg-white/5 transition-colors">
                  <ChevronLeft className="w-4 h-4 text-white/30" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <div className="mb-3">
                  <input
                    className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white/70 outline-none focus:border-violet-500/30"
                    aria-label="Filter documents"
                    placeholder="Filter documents..."
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                </div>
                {loadError && (
                  <div role="alert" className="mb-3 rounded-xl px-4 py-3 bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                    Your documents could not be loaded. {loadError}{" "}
                    <button onClick={fetchDocuments} className="underline">Retry</button>
                  </div>
                )}
                <FileUpload
                  documents={filteredDocuments}
                  uploading={uploading}
                  errors={errors}
                  onUpload={upload}
                  onReject={reportError}
                  onDelete={removeDocument}
                  selectedIds={selectedIds}
                  onToggleSelect={handleToggleSelect}
                  onPreview={handlePreview}
                />
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <main className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center gap-3 px-3 sm:px-6 py-3 border-b border-white/5">
          {!sidebarOpen && (
            <button onClick={() => setSidebarOpen(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-white/60 hover:bg-white/5 transition-colors">
              <ChevronRight className="w-4 h-4" /> Documents
            </button>
          )}
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs text-white/60 font-mono">Powered by Groq</span>
          </div>
          {messages.length > 0 && (
            <button onClick={clearChat} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors text-white/60 hover:text-red-300">
              <Trash2 className="w-3.5 h-3.5" /><span className="text-xs">Clear</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6">
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center max-w-md">
                <div className="w-20 h-20 mx-auto mb-6 rounded-3xl bg-gradient-to-br from-violet-600/20 to-indigo-600/20 border border-violet-500/10 flex items-center justify-center">
                  <Sparkles className="w-10 h-10 text-violet-400/50" />
                </div>
                <h3 className="text-2xl font-bold text-white mb-3">Ready to study</h3>
                <p className="text-white/60 leading-relaxed mb-6">
                  {documents.length === 0 ? "Upload your PDFs under Documents, then ask any question."
                    : readyCount > 0 ? `${readyCount} document${readyCount > 1 ? "s" : ""} indexed. Ask me anything!`
                    : documents.some((d) => d.status === "processing") ? "Documents are still processing..."
                    : "None of your documents could be read. Try uploading another PDF."}
                </p>
                {readyCount > 0 && (
                  <div className="flex flex-wrap justify-center gap-2">
                    {["Summarize my notes", "What are the key concepts?", "Compare topics across files"].map((s) => (
                      <button key={s} onClick={() => { setInput(s); inputRef.current?.focus(); }}
                        className="px-4 py-2 rounded-xl glass-card glass-card-hover text-sm text-white/60 hover:text-white/70 transition-colors">{s}</button>
                    ))}
                  </div>
                )}
              </motion.div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.filter((msg) => msg.content).map((msg) => (
                <ChatMessage key={msg.id} message={msg} onOpenSource={handleOpenSource} />
              ))}
              {isLoading && !messages.at(-1)?.content && (
                <div className="flex gap-4">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div className="glass-card rounded-2xl px-5 py-4"><LoadingDots /></div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          )}
        </div>

        <div className="px-3 sm:px-6 pb-4 sm:pb-6">
          <div className="max-w-3xl mx-auto">
            <div className="glass-card rounded-2xl p-3 flex items-end gap-3 focus-within:border-violet-500/30 transition-colors">
              <textarea ref={inputRef} value={input} onChange={handleTextareaInput} onKeyDown={handleKeyDown}
                aria-label="Question"
                placeholder={nothingSelected ? "Select at least one document to search..." : readyCount > 0 ? "Ask about your documents..." : "Upload PDFs first, then ask questions..."}
                rows={1} className="flex-1 bg-transparent text-white text-sm placeholder-white/50 resize-none outline-none py-2 px-2 max-h-[150px]"
                disabled={isLoading} />
              <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={handleSend}
                disabled={!canSend} aria-label="Send question"
                className="flex-shrink-0 w-10 h-10 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 flex items-center justify-center text-white disabled:opacity-30 disabled:cursor-not-allowed hover:from-violet-500 hover:to-indigo-500 transition-all shadow-lg shadow-violet-500/20">
                <Send className="w-4 h-4" />
              </motion.button>
            </div>
            <p className="text-center text-[11px] text-white/50 mt-2">ScholarSync can make mistakes. Verify important information.</p>
          </div>
        </div>
      </main>

      {previewUrl && (
        <Suspense fallback={null}>
          <DocumentPreview url={previewUrl} initialPage={previewPage} onClose={closePreview} />
        </Suspense>
      )}
    </div>
  );
}
