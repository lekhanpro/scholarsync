import type { Request, Response, NextFunction } from "express";
import { getUserFromToken } from "../config/supabase.js";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email?: string;
  };
}

export function getBearerToken(header?: string): string | undefined {
  return /^Bearer\s+(\S+)$/i.exec(header || "")?.[1];
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const user = await getUserFromToken(getBearerToken(req.headers.authorization));
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  req.user = { id: user.id, email: user.email ?? undefined };
  next();
}
