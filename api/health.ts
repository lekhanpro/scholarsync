import type { ApiRequest, ApiResponse } from "../server/src/serverless.js";

export default function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "ScholarSync API",
  });
}
