import http from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";

type Row = Record<string, any>;

export const ALICE = { id: "11111111-1111-4111-8111-111111111111", email: "alice@example.com" };
export const BOB = { id: "22222222-2222-4222-8222-222222222222", email: "bob@example.com" };

const users: Record<string, typeof ALICE> = { "alice-token": ALICE, "bob-token": BOB };

/** Bag-of-words vector: texts that share words score as similar. */
function embed(text: string): number[] {
  const vector = new Array(384).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]{3,}/g) || []) {
    let hash = 0;
    for (const char of word) hash = (hash * 31 + char.charCodeAt(0)) % 384;
    vector[hash] += 1;
  }
  const norm = Math.hypot(...vector) || 1;
  return vector.map((value) => value / norm);
}

const dot = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + value * b[i], 0);

/**
 * An in-memory stand-in for the parts of Supabase, HuggingFace and Groq that
 * the server calls over HTTP. Set `failures` to make a service misbehave.
 */
export async function startFakeBackend(port = 0) {
  const tables: Record<string, Row[]> = { documents: [], document_chunks: [] };
  const files = new Map<string, Buffer>();
  const groqRequests: any[] = [];
  const failures: { auth?: boolean; embeddings?: number; groqMidStream?: boolean } = {};

  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url!, "http://fake");
    const body = () => JSON.parse(raw.toString());
    const json = (value: unknown, status = 200, headers = {}) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        ...headers,
      });
      res.end(JSON.stringify(value));
    };

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*, authorization, apikey, content-type, x-client-info, x-supabase-api-version",
        "Access-Control-Allow-Methods": "*",
      });
      res.end();
      return;
    }

    if (url.pathname === "/auth/v1/user") {
      if (failures.auth) return json({ message: "down" }, 500);
      const user = users[(req.headers.authorization || "").replace("Bearer ", "")];
      return user ? json(user) : json({ message: "invalid JWT" }, 401);
    }
    if (url.pathname === "/auth/v1/token") {
      const user = Object.entries(users).find(([, value]) => value.email === body().email);
      if (!user) return json({ error_code: "invalid_credentials", msg: "Invalid login credentials" }, 400);
      return json({
        access_token: user[0],
        refresh_token: "refresh",
        token_type: "bearer",
        expires_in: 3600,
        user: user[1],
      });
    }
    if (url.pathname === "/auth/v1/signup") return json({ id: randomUUID(), email: body().email });
    if (url.pathname === "/auth/v1/logout") return json({});

    if (url.pathname.startsWith("/storage/v1/object/")) {
      const key = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\/(sign\/)?/, ""));
      if (url.pathname.includes("/object/sign/")) {
        if (req.method === "POST") return json({ signedURL: `/object/sign/${key}?token=t` });
        res.writeHead(200, { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*" });
        res.end(files.get(key));
        return;
      }
      if (req.method === "DELETE") {
        for (const name of body().prefixes) files.delete(`${key}/${name}`);
        return json([]);
      }
      if (!/^[\w./-]+$/.test(key)) return json({ error: "InvalidKey", message: "Invalid key" }, 400);
      files.set(key, raw);
      return json({ Key: key, Id: randomUUID() });
    }

    if (url.pathname === "/rest/v1/rpc/match_documents") {
      const args = body();
      const query = JSON.parse(args.query_embedding);
      const matches = tables.document_chunks
        .filter((row) => row.user_id === args.filter_user_id)
        .filter((row) => !args.filter_document_ids || args.filter_document_ids.includes(row.document_id))
        .map((row) => ({ ...row, similarity: dot(query, JSON.parse(row.embedding)) }))
        .filter((row) => row.similarity > args.match_threshold)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, args.match_count);
      return json(matches);
    }

    const table = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1];
    if (table) {
      const matches = (row: Row) =>
        [...url.searchParams].every(([column, filter]) => {
          if (filter.startsWith("eq.")) return String(row[column]) === filter.slice(3);
          if (filter.startsWith("in.(")) {
            return filter.slice(4, -1).split(",").map((v) => v.replace(/"/g, "")).includes(String(row[column]));
          }
          return true;
        });
      const reply = (rows: Row[]) => {
        const single = String(req.headers.accept).includes("vnd.pgrst.object");
        const range = { "Content-Range": `*/${rows.length}` };
        if (req.method === "HEAD") {
          res.writeHead(200, range);
          res.end();
        } else if (single && rows.length !== 1) {
          json({ code: "PGRST116", message: "no rows", details: "The result contains 0 rows" }, 406);
        } else {
          json(single ? rows[0] : rows, 200, range);
        }
      };

      if (req.method === "POST") {
        const rows = ([] as Row[]).concat(body()).map((row) => ({
          total_pages: 0,
          total_chunks: 0,
          created_at: new Date().toISOString(),
          ...row,
        }));
        tables[table].push(...rows);
        return reply(rows);
      }
      const selected = tables[table].filter(matches);
      if (req.method === "PATCH") selected.forEach((row) => Object.assign(row, body()));
      if (req.method === "DELETE") {
        tables[table] = tables[table].filter((row) => !selected.includes(row));
        if (table === "documents") {
          const ids = selected.map((row) => row.id);
          tables.document_chunks = tables.document_chunks.filter((c) => !ids.includes(c.document_id));
        }
      }
      return reply(selected);
    }

    if (url.pathname === "/embeddings") {
      if (failures.embeddings) return json({ error: "secret upstream detail" }, failures.embeddings);
      return json(body().inputs.map(embed));
    }

    if (url.pathname === "/openai/v1/chat/completions") {
      const request = body();
      groqRequests.push(request);
      if (!request.stream) {
        const rewriting = request.messages[0].content.startsWith("Rewrite follow-up");
        const content = rewriting
          ? '{"standaloneQuery":"gradient descent update rule","expansions":["learning rate"]}'
          : "Pointers store addresses [S1].";
        return json({ choices: [{ message: { role: "assistant", content } }] });
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const send = (content: string) =>
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
      send("Pointers store ");
      if (failures.groqMidStream) {
        res.write(`data: ${JSON.stringify({ error: { message: "secret upstream detail" } })}\n\n`);
        res.end();
        return;
      }
      send("addresses [S1].");
      res.end("data: [DONE]\n\n");
      return;
    }

    json({ message: `Unhandled ${req.method} ${url.pathname}` }, 404);
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url,
    files,
    failures,
    groqRequests,
    table: (name: string) => tables[name],
    /** Environment that points the server at this fake. */
    env: {
      SUPABASE_URL: url,
      SUPABASE_SERVICE_ROLE_KEY: "service",
      HF_API_KEY: "hf",
      HF_API_URL: `${url}/embeddings`,
      HF_MAX_RETRIES: "0",
      GROQ_API_KEY: "groq",
      GROQ_BASE_URL: url,
      POSTHOG_KEY: "",
      OCR_ENABLED: "false",
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
