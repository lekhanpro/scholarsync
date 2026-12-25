import assert from "node:assert/strict";
import test from "node:test";

process.env.GROQ_API_KEY ||= "test";
const { resolveModel } = await import("../src/config/groq.ts");

test("a configured model is used, unless Groq has retired it", () => {
  assert.equal(resolveModel("qwen/qwen3.6-27b"), "qwen/qwen3.6-27b");
  assert.equal(resolveModel(undefined), "openai/gpt-oss-120b");
  assert.equal(resolveModel("llama-3.3-70b-versatile"), "openai/gpt-oss-120b");
});
