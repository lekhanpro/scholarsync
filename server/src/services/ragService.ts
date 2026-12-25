import { supabaseAdmin, STORAGE_BUCKET } from "../config/supabase.js";
import {
  groq,
  GROQ_MODEL,
  GROQ_TEMPERATURE,
  GROQ_MAX_TOKENS,
} from "../config/groq.js";
import { parsePDFBuffer } from "./pdfService.js";
import { generateEmbeddings } from "./embeddingService.js";
import { buildDocumentChunks } from "./chunkingService.js";
import {
  prepareRetrievalContext,
  type ConversationMessage,
  type RetrievedSource,
} from "./retrievalService.js";
import { randomUUID } from "crypto";
import { HttpError } from "../lib/httpError.js";
import type { ChatRequest } from "../lib/validation.js";

export interface DocumentRecord {
  id: string;
  user_id: string;
  filename: string;
  original_name: string;
  total_pages: number;
  total_chunks: number;
  status: "processing" | "ready" | "error";
  error_message?: string;
  storage_path?: string;
  created_at: string;
}

export interface ChatResponse {
  answer: string;
  sources: Array<{
    document_id: string;
    filename: string;
    page_number: number;
    excerpt: string;
    similarity: number;
  }>;
  model: string;
}

export interface ChatStream {
  stream: AsyncIterable<string>;
  sources: ChatResponse["sources"];
  model: string;
}

const MAX_DOCS_PER_USER = parseInt(process.env.MAX_DOCS_PER_USER || "200", 10);

/** Stores an uploaded PDF, then extracts, embeds and indexes its text. */
export async function ingestPdf(
  userId: string,
  file?: { originalname: string; buffer: Buffer }
): Promise<DocumentRecord> {
  if (!file) throw new HttpError(400, "No file uploaded");
  // Viewers accept leading bytes before the header, so look near the start.
  if (!file.buffer.subarray(0, 1024).includes("%PDF-")) {
    throw new HttpError(400, "The file is not a valid PDF");
  }

  const { count, error: countError } = await supabaseAdmin
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (countError) throw new Error(`Failed to count documents: ${countError.message}`);
  if ((count ?? 0) >= MAX_DOCS_PER_USER) {
    throw new HttpError(429, "Document limit reached");
  }

  const storagePath = `${userId}/${Date.now()}-${toStorageName(file.originalname)}`;
  const bucket = supabaseAdmin.storage.from(STORAGE_BUCKET);
  const { error: storageError } = await bucket.upload(storagePath, file.buffer, {
    contentType: "application/pdf",
    upsert: false,
  });
  if (storageError) throw new Error(`Failed to store file: ${storageError.message}`);

  let document: DocumentRecord;
  try {
    document = await createDocumentRecord(userId, file.originalname, storagePath);
  } catch (error) {
    await bucket.remove([storagePath]);
    throw error;
  }

  return processDocumentBuffer(document.id, userId, file.originalname, file.buffer);
}

/**
 * Storage is accessed with the service role, so a row must never lead to
 * another user's file, even if its path was changed outside this server.
 */
function ownsStoragePath(userId: string, storagePath?: string | null): storagePath is string {
  const parts = storagePath?.split("/") ?? [];
  return parts.length === 2 && parts[0] === userId;
}

/** Supabase Storage rejects keys with accents and most symbols. */
export function toStorageName(originalName: string): string {
  const ascii = originalName
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_");
  return ascii.slice(-120) || "document.pdf";
}

export async function createDocumentRecord(
  userId: string,
  originalName: string,
  storagePath?: string
): Promise<DocumentRecord> {
  const docId = randomUUID();

  const { data, error } = await supabaseAdmin
    .from("documents")
    .insert({
      id: docId,
      user_id: userId,
      filename: storagePath?.split("/").pop() || originalName,
      original_name: originalName,
      status: "processing",
      storage_path: storagePath || null,
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`Failed to create document record: ${error.message}`);
  }

  return data as DocumentRecord;
}

export async function processDocumentBuffer(
  docId: string,
  userId: string,
  originalName: string,
  buffer: Buffer
): Promise<DocumentRecord> {
  try {
    const parsed = await parsePDFBuffer(buffer);
    const chunks = await buildDocumentChunks(parsed.pages, originalName);

    if (chunks.length === 0) {
      throw new HttpError(422, "No readable text was found in this PDF");
    }

    await storeChunks(docId, userId, chunks);

    const { data, error } = await supabaseAdmin
      .from("documents")
      .update({
        status: "ready",
        total_pages: parsed.totalPages,
        total_chunks: chunks.length,
        error_message: null,
      })
      .eq("id", docId)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw new Error(`Failed to update document status: ${error.message}`);
    }

    return data as DocumentRecord;
  } catch (error) {
    // Chunks of a half-indexed document would still turn up in searches.
    await supabaseAdmin
      .from("document_chunks")
      .delete()
      .eq("document_id", docId)
      .eq("user_id", userId);
    await supabaseAdmin
      .from("documents")
      .update({
        status: "error",
        error_message:
          error instanceof HttpError ? error.message : "Processing failed. Please try again.",
      })
      .eq("id", docId)
      .eq("user_id", userId);
    throw error;
  }
}

async function storeChunks(
  docId: string,
  userId: string,
  chunks: Awaited<ReturnType<typeof buildDocumentChunks>>
) {
  const embeddings = await generateEmbeddings(chunks.map((chunk) => chunk.content));

  const rows = chunks.map((chunk, index) => ({
    id: randomUUID(),
    document_id: docId,
    user_id: userId,
    content: chunk.content,
    page_number: chunk.pageNumber,
    chunk_index: chunk.chunkIndex,
    metadata: chunk.metadata,
    embedding: JSON.stringify(embeddings[index]),
  }));

  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50);
    const { error } = await supabaseAdmin.from("document_chunks").insert(batch);

    if (error) {
      throw new Error(`Failed to store chunks (batch ${i}): ${error.message}`);
    }
  }
}

export async function ragChat(
  userId: string,
  { query, documentIds, conversationHistory }: ChatRequest
): Promise<ChatResponse> {
  const retrieval = await prepareRetrievalContext(
    userId,
    query,
    documentIds,
    conversationHistory
  );

  if (retrieval.sources.length === 0) {
    return buildNoResultsResponse();
  }

  const completion = await groq.chat.completions.create({
    model: GROQ_MODEL,
    messages: buildChatMessages(
      buildGroundedSystemPrompt(retrieval.promptContext),
      query,
      conversationHistory
    ),
    temperature: GROQ_TEMPERATURE,
    max_tokens: GROQ_MAX_TOKENS,
    top_p: 0.9,
  });

  const answer =
    completion.choices[0]?.message?.content ||
    "I was unable to generate a response. Please try again.";

  return {
    answer,
    sources: buildSourcesResponse(retrieval.sources),
    model: GROQ_MODEL,
  };
}

export async function ragChatStream(
  userId: string,
  { query, documentIds, conversationHistory }: ChatRequest
): Promise<ChatStream> {
  const retrieval = await prepareRetrievalContext(
    userId,
    query,
    documentIds,
    conversationHistory
  );

  if (retrieval.sources.length === 0) {
    const { answer, sources, model } = buildNoResultsResponse();
    return {
      stream: (async function* () {
        yield answer;
      })(),
      sources,
      model,
    };
  }

  const response = await groq.chat.completions.create({
    model: GROQ_MODEL,
    messages: buildChatMessages(
      buildGroundedSystemPrompt(retrieval.promptContext),
      query,
      conversationHistory
    ),
    temperature: GROQ_TEMPERATURE,
    max_tokens: GROQ_MAX_TOKENS,
    top_p: 0.9,
    stream: true,
  });

  return {
    stream: (async function* () {
      for await (const chunk of response) {
        const token = chunk.choices[0]?.delta?.content;
        if (token) yield token;
      }
    })(),
    sources: buildSourcesResponse(retrieval.sources),
    model: GROQ_MODEL,
  };
}

function buildGroundedSystemPrompt(context: string): string {
  return `You are ScholarSync, an AI study assistant. Answer ONLY with evidence from the provided sources.

Rules:
1. Use only the source blocks below. If they are insufficient, say so.
2. Cite every factual claim with one or more bracketed source IDs like [S1] or [S1][S3].
3. Never cite a source ID that is not provided.
4. Prefer concise synthesis over copying long quotes.
5. If documents disagree, explain the disagreement and cite both sides.

Sources:
${context}`;
}

function buildChatMessages(
  systemPrompt: string,
  query: string,
  conversationHistory?: ConversationMessage[]
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
  ];

  messages.push(...(conversationHistory ?? []), { role: "user", content: query });
  return messages;
}

function buildSourcesResponse(sources: RetrievedSource[]): ChatResponse["sources"] {
  return sources.map((source) => ({
    document_id: source.document_id,
    filename: source.filename,
    page_number: source.page_number,
    excerpt: source.excerpt,
    similarity: source.similarity,
  }));
}

function buildNoResultsResponse(): ChatResponse {
  return {
    answer:
      "I couldn't find enough grounded evidence in your uploaded documents to answer that confidently. Try rephrasing the question or selecting the most relevant PDFs.",
    sources: [],
    model: GROQ_MODEL,
  };
}

export async function listDocuments(userId: string): Promise<DocumentRecord[]> {
  const { data, error } = await supabaseAdmin
    .from("documents")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to list documents: ${error.message}`);
  return data || [];
}

export async function deleteDocument(userId: string, docId: string): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("documents")
    .delete()
    .eq("id", docId)
    .eq("user_id", userId)
    .select("storage_path");
  if (error) throw new Error(`Failed to delete document: ${error.message}`);
  if (!data?.length) throw new HttpError(404, "Document not found");

  const storagePath = data[0].storage_path;
  if (ownsStoragePath(userId, storagePath)) {
    const { error: storageError } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .remove([storagePath]);
    if (storageError) {
      console.error(`[Delete] File left in storage for ${docId}: ${storageError.message}`);
    }
  }
}

export async function getSignedDocumentUrl(
  userId: string,
  docId: string
): Promise<string> {
  const { data: doc, error } = await supabaseAdmin
    .from("documents")
    .select("storage_path")
    .eq("id", docId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new Error(`Failed to load document: ${error.message}`);
  if (!doc || !ownsStoragePath(userId, doc.storage_path)) throw new HttpError(404, "Document not found");

  const { data, error: urlError } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(doc.storage_path, 60 * 10);

  if (urlError || !data?.signedUrl) {
    throw new Error(`Failed to create signed URL: ${urlError?.message}`);
  }

  return data.signedUrl;
}
