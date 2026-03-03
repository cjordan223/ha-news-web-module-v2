const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const apicache = require("apicache");
const path = require("path");
const { fetchAllSources } = require("./sources");

const app = express();
const PORT = process.env.PORT || 4000;

/* ─── Security Middleware ────────────────────────────────── */

// Standard security headers (XSS, content-type sniffing, etc.)
app.use(helmet());

// CORS: restrict origins in production, permissive in dev
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",")
  : undefined; // undefined = allow all (dev mode)

app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    methods: ["GET"],
  })
);

// Rate-limit the API: 60 requests per 15-minute window per IP
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: "Too many requests, please try again later." },
});
app.use("/api/", apiLimiter);

// Serve the built frontend in production
app.use(express.static(path.join(__dirname, "..", "dist")));

/* ─── Cache: 20-min TTL, serve stale on upstream failure ── */
const cache = apicache.middleware;
app.use("/api/news", cache("20 minutes"));

/* ─── News aggregation endpoint ──────────────────────────── */
app.get("/api/news", async (_req, res) => {
  try {
    const articles = await fetchAllSources();
    return res.json({ ok: true, articles });
  } catch (err) {
    console.error("[/api/news] All sources failed:", err.message);
    // apicache will still serve stale data if available.
    // If there is nothing cached, return a graceful empty response.
    return res.status(502).json({
      ok: false,
      articles: [],
      error: "Upstream sources temporarily unavailable",
    });
  }
});

/* ─── Fallback: serve index.html for client-side routes ── */
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "dist", "index.html"));
});

app.listen(PORT, () =>
  console.log(`[media-module] Server listening on http://localhost:${PORT}`)
);
