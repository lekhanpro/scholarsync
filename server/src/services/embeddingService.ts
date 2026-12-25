import "../config/env.js";

const HF_API_KEY = process.env.HF_API_KEY;
const HF_TIMEOUT_MS = parseInt(process.env.HF_TIMEOUT_MS || "20000", 10);
const HF_MAX_RETRIES = parseInt(process.env.HF_MAX_RETRIES || "3", 10);
const MODEL_ID = "sentence-transformers/all-MiniLM-L6-v2";
const API_URL =
  process.env.HF_API_URL ||
  `https://router.huggingface.co/hf-inference/models/${MODEL_ID}/pipeline/feature-extraction`;
const BATCH_SIZE = 32;
const EMBEDDING_CACHE_LIMIT = parseInt(process.env.RAG_EMBEDDING_CACHE_LIMIT || "128", 10);
const queryCache = new Map<string, Promise<number[]>>();

if (!HF_API_KEY) {
  throw new Error("Missing HF_API_KEY in environment variables");
}

class PermanentError extends Error {}

async function requestEmbeddings(inputs: string[]): Promise<number[][]> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HF_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ inputs }),
        signal: AbortSignal.timeout(HF_TIMEOUT_MS),
      });

      if (!response.ok) {
        const message = `HuggingFace API error (${response.status}): ${await response.text()}`;
        const retryable =
          response.status === 408 || response.status === 429 || response.status >= 500;
        throw retryable ? new Error(message) : new PermanentError(message);
      }

      const embeddings = await response.json();
      if (!isEmbeddingBatch(embeddings, inputs.length)) {
        throw new PermanentError("Unexpected embedding format from HuggingFace API");
      }
      return embeddings;
    } catch (error) {
      if (error instanceof PermanentError || attempt >= HF_MAX_RETRIES) throw error;
      const backoff = Math.min(2000 * Math.pow(2, attempt), 10000);
      await new Promise((resolve) => setTimeout(resolve, backoff));
    }
  }
}

function isEmbeddingBatch(value: unknown, size: number): value is number[][] {
  return (
    Array.isArray(value) &&
    value.length === size &&
    value.every((row) => Array.isArray(row) && row.length > 0 && typeof row[0] === "number")
  );
}

function normalizeEmbeddingInput(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, 8000);
  if (!clean) throw new Error("Cannot generate embedding for empty text");
  return clean;
}

/** Embeds a search query. Repeated queries are served from a small cache. */
export async function generateEmbedding(text: string): Promise<number[]> {
  const input = normalizeEmbeddingInput(text);

  let cached = queryCache.get(input);
  if (!cached) {
    cached = requestEmbeddings([input]).then(([embedding]) => embedding);
    queryCache.set(input, cached);
    // A failed request must not be remembered as the answer.
    cached.catch(() => queryCache.delete(input));
    if (queryCache.size > EMBEDDING_CACHE_LIMIT) {
      queryCache.delete(queryCache.keys().next().value!);
    }
  }

  return cached;
}

/** Embeds document chunks in batches, in order. */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const embeddings: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE).map(normalizeEmbeddingInput);
    embeddings.push(...(await requestEmbeddings(batch)));
  }
  return embeddings;
}
