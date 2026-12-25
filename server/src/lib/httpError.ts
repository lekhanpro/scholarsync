/** An error whose message is safe to show to the caller. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** Maps any thrown value to a status and a message that leaks no internals. */
export function toPublicError(error: unknown): { status: number; message: string } {
  if (error instanceof HttpError) {
    return { status: error.status, message: error.message };
  }

  const { code, type } = (error ?? {}) as { code?: string; type?: string };
  if (code === "LIMIT_FILE_SIZE") {
    return { status: 413, message: "File size must be under 50MB" };
  }
  if (code?.startsWith("LIMIT_")) {
    return { status: 400, message: "Send one PDF in the form field \"pdf\"" };
  }
  if (type === "entity.too.large") {
    return { status: 413, message: "Request body is too large" };
  }
  if (type === "entity.parse.failed" || error instanceof SyntaxError) {
    return { status: 400, message: "Request body is not valid JSON" };
  }

  return { status: 500, message: "Internal server error" };
}
