import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

// In production the host provides the environment; locally it comes from the
// repository's root .env, wherever the process was started.
if (process.env.NODE_ENV !== "production") {
  const here = path.dirname(fileURLToPath(import.meta.url));
  dotenv.config({ path: path.resolve(here, "../../../.env"), quiet: true });
}
