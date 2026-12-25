import "./config/env.js";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import uploadRoutes from "./routes/uploadRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";

const isProduction = process.env.NODE_ENV === "production";
const RATE_LIMIT_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MS || "60000", 10);
const RATE_LIMIT_MAX = parseInt(process.env.RATE_LIMIT_MAX || "120", 10);
const clientDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../client/dist"
);

const originOf = (url?: string) => {
  if (!url || !URL.canParse(url)) return [];
  return [new URL(url).origin];
};

const app = express();

app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // The browser talks to Supabase (sign-in, PDF previews), Google Fonts
        // and PostHog directly, so Helmet's same-origin defaults block the app.
        "connect-src": [
          "'self'",
          ...originOf(process.env.SUPABASE_URL),
          ...originOf(process.env.POSTHOG_HOST),
          "https://*.posthog.com",
        ],
        "script-src": ["'self'", "'wasm-unsafe-eval'", "https://*.posthog.com"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
        "img-src": ["'self'", "data:", "blob:"],
        "worker-src": ["'self'", "blob:"],
      },
    },
  })
);

app.use(
  "/api",
  rateLimit({
    windowMs: RATE_LIMIT_WINDOW_MS,
    limit: RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please wait a moment and try again." },
  }),
  cors({
    origin: isProduction
      ? process.env.CLIENT_URL || false
      : ["http://localhost:5173", "http://localhost:3000"],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
  express.json({ limit: "1mb" })
);

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "ScholarSync API",
  });
});

app.use("/api", uploadRoutes);
app.use("/api", chatRoutes);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

if (isProduction) {
  app.use(express.static(clientDist));
  app.get("/{*path}", (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

app.use(errorHandler);

export default app;
