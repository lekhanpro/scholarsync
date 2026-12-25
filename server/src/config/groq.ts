import "./env.js";
import Groq from "groq-sdk";

const apiKey = process.env.GROQ_API_KEY;

if (!apiKey) {
  throw new Error("Missing GROQ_API_KEY in environment variables");
}

export const groq = new Groq({ apiKey });

const DEFAULT_MODEL = "openai/gpt-oss-120b";

// Groq shut this model down on 2026-08-16 (https://console.groq.com/docs/deprecations).
// Deployments that still name it in GROQ_MODEL would otherwise fail every request.
const RETIRED_MODELS = new Set(["llama-3.3-70b-versatile"]);

export function resolveModel(configured?: string): string {
  const model = configured?.trim();
  if (!model) return DEFAULT_MODEL;
  if (RETIRED_MODELS.has(model)) {
    console.warn(`[Groq] GROQ_MODEL "${model}" has been retired; using ${DEFAULT_MODEL}`);
    return DEFAULT_MODEL;
  }
  return model;
}

export const GROQ_MODEL = resolveModel(process.env.GROQ_MODEL);
export const GROQ_TEMPERATURE = parseFloat(process.env.GROQ_TEMPERATURE || "0.3");
export const GROQ_MAX_TOKENS = parseInt(process.env.GROQ_MAX_TOKENS || "4096", 10);
