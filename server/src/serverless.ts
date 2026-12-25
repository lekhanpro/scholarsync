import type { IncomingMessage, ServerResponse } from "http";
import type { User } from "@supabase/supabase-js";
import { getUserFromToken } from "./config/supabase.js";
import { HttpError, toPublicError } from "./lib/httpError.js";
import { getBearerToken } from "./middleware/auth.js";

/** The parts of Vercel's Node.js request and response that the functions use. */
export interface ApiRequest extends IncomingMessage {
  query: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(body: unknown): ApiResponse;
}

/**
 * Wraps a Vercel function with what every authenticated endpoint needs: CORS,
 * method check, authentication and error handling. Any origin is allowed
 * because access depends on the bearer token alone, never on cookies.
 */
export function authenticated(
  method: "GET" | "POST" | "DELETE",
  handler: (req: ApiRequest, res: ApiResponse, user: User) => Promise<void>
) {
  return async (req: ApiRequest, res: ApiResponse): Promise<void> => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", `${method}, OPTIONS`);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (req.method === "OPTIONS") {
      res.status(200).end();
      return;
    }

    try {
      if (req.method !== method) throw new HttpError(405, "Method not allowed");
      const user = await getUserFromToken(getBearerToken(req.headers.authorization));
      if (!user) throw new HttpError(401, "Unauthorized");
      await handler(req, res, user);
    } catch (error) {
      const { status, message } = toPublicError(error);
      if (status >= 500) console.error(`[API] ${req.method} ${req.url}: ${(error as Error).message}`);
      if (res.headersSent) res.end();
      else res.status(status).json({ error: message });
    }
  };
}
