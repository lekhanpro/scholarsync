import { Request, Response, NextFunction } from "express";
import { toPublicError } from "../lib/httpError.js";

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { status, message } = toPublicError(err);
  if (status >= 500) console.error(`[Error] ${req.method} ${req.path}: ${err.message}`);

  if (res.headersSent) {
    next(err);
    return;
  }

  res.status(status).json({
    error: message,
    details: status >= 500 && process.env.NODE_ENV === "development" ? err.message : undefined,
  });
}
