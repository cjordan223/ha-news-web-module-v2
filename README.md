# External News Module

A **decoupled, zero-authentication** React news widget backed by an Express aggregation proxy. Designed to drop into any dashboard as a self-contained module with no coupling to host-app internals.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Directory Structure](#directory-structure)
3. [Prerequisites](#prerequisites)
4. [Installation](#installation)
5. [Running Locally](#running-locally)
6. [Production Build & Deployment](#production-build--deployment)
7. [Integrating Into a Host Application](#integrating-into-a-host-application)
8. [Configuration & Customisation](#configuration--customisation)
9. [API Reference](#api-reference)
10. [Design Decisions](#design-decisions)
11. [Troubleshooting](#troubleshooting)

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│  Host Dashboard (any app)                                    │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  <div data-module-slot="external-news-module"          │  │
│  │       id="external-news-module-root"></div>            │  │
│  │                                                        │  │
│  │  ┌──────────────────────────────────┐                  │  │
│  │  │  React <NewsFeed /> Component    │                  │  │
│  │  │  ├─ Loading  → Skeleton shimmer  │                  │  │
│  │  │  ├─ Data     → 5-7 headlines     │                  │  │
│  │  │  └─ Error    → Calm fallback     │                  │  │
│  │  └──────────────┬───────────────────┘                  │  │
│  └─────────────────┼──────────────────────────────────────┘  │
│                    │  fetch("/api/news")                      │
└────────────────────┼─────────────────────────────────────────┘
                     │
          ┌──────────▼──────────┐
          │  Express Proxy      │
          │  GET /api/news      │
          │  (apicache 20 min)  │
          └──────────┬──────────┘
                     │  Promise.allSettled
        ┌────────────┼────────────┐
        ▼            ▼            ▼
   Spaceflight    Hacker News   BBC World
   News API v4    Firebase API   RSS (XML)
   (JSON)         (JSON)         (rss-to-json)
```

### Data Flow

1. The **React component** (`NewsFeed.jsx`) makes a single `fetch("/api/news")` call on mount.
2. The **Express proxy** (`server/index.js`) handles this request, delegating to `server/sources.js`.
3. `sources.js` fetches three upstream APIs **in parallel** via `Promise.allSettled`:
   - **Spaceflight News API v4** — direct JSON, no auth.
   - **Hacker News Firebase API** — direct JSON, no auth.
   - **BBC World RSS** — XML feed parsed to JSON via `rss-to-json`.
4. Individual source failures are silently swallowed; the remaining sources still return data.
5. Results are **normalised**, sorted newest-first, and capped at 20 articles.
6. The response is **cached for 20 minutes** by `apicache`. If all upstream sources fail on a subsequent request, the stale cached response is served automatically.

---

## Directory Structure

```
Media-Module/
├── server/
│   ├── index.js               # Express server, CORS, caching, route
│   └── sources.js             # Upstream fetchers + normaliser + aggregator
├── src/
│   ├── index.jsx              # React entry point — finds mount slot, renders <NewsFeed />
│   ├── components/
│   │   └── NewsFeed.jsx       # Main component with three render states
│   └── styles/
│       └── NewsFeed.module.css # Scoped glassmorphism styles (CSS Modules)
├── public/
│   └── index.html             # Dev shell (dark gradient preview page)
├── webpack.config.js          # Build config: Babel, CSS Modules, dev proxy
├── babel.config.json          # @babel/preset-env + preset-react (automatic JSX)
├── package.json
└── README.md                  ← you are here
```

---

## Prerequisites

| Tool | Version |
|------|---------|
| **Node.js** | >= 18.x |
| **npm** | >= 9.x |

No API keys or authentication tokens are required. All upstream sources are unauthenticated public APIs.

---

## Installation

```bash
# 1. Clone / copy this module into your workspace
git clone <repo-url> Media-Module
cd Media-Module

# 2. Install dependencies
npm install
```

This installs both the server runtime dependencies and the frontend build toolchain.

### Dependency Breakdown

| Package | Role |
|---------|------|
| `express` | HTTP server |
| `cors` | Cross-origin headers for dev/proxy setups |
| `apicache` | In-memory route caching (20-min TTL) |
| `axios` | HTTP client for upstream API calls |
| `rss-to-json` | Parses XML RSS feeds into JSON |
| `helmet` | Sets standard security HTTP headers |
| `express-rate-limit` | Rate-limits API requests to prevent abuse |
| `react` / `react-dom` | UI framework |
| `webpack` / `babel-loader` | Build toolchain |
| `css-loader` (modules mode) | Scoped CSS class names |

---

## Running Locally

You need **two terminals** during development:

### Terminal 1 — Start the Express proxy

```bash
npm run dev:server
# → [media-module] Server listening on http://localhost:4000
```

### Terminal 2 — Start the Webpack dev server

```bash
npm run dev:client
# → Opens http://localhost:3000 in your browser
```

The Webpack dev server **proxies** all `/api/*` requests to `localhost:4000`, so the React component transparently hits the Express backend.

### Quick verification

```bash
curl http://localhost:4000/api/news | jq '.articles | length'
# → 20
```

---

## Production Build & Deployment

### Build the frontend bundle

```bash
npm run build
```

This outputs to `dist/`:

```
dist/
├── external-news-module.<hash>.js    # Hashed JS bundle
├── main.<hash>.css                   # Extracted CSS (CSS Modules)
└── index.html                        # HTML entry (with injected script/link tags)
```

### Run in production

```bash
npm start
# or: NODE_ENV=production node server/index.js
```

The Express server serves both the API (`/api/news`) and the static `dist/` folder on a single port (default `4000`). Set the port with the `PORT` environment variable:

```bash
PORT=8080 npm start
```

---

## Integrating Into a Host Application

This module is designed to be **dropped into any existing app**. There are two integration paths:

### Option A: Mount the pre-built bundle (recommended)

1. **Copy `dist/` output** into your host app's static assets.
2. **Add the mount point** anywhere in your host HTML:
   ```html
   <div data-module-slot="external-news-module" id="external-news-module-root"></div>
   ```
3. **Include the JS and CSS** from the build output:
   ```html
   <link rel="stylesheet" href="/assets/media-module/main.<hash>.css" />
   <script src="/assets/media-module/external-news-module.<hash>.js"></script>
   ```
4. **Proxy `/api/news`** from your host server to the running Express proxy, or run the Express server as a sidecar on a separate port and adjust the fetch URL.

The entry script (`src/index.jsx`) auto-discovers the mount point via:
```js
document.querySelector('[data-module-slot="external-news-module"]')
// fallback:
document.getElementById("external-news-module-root")
```

### Option B: Import the React component directly

If your host app uses React and a compatible build system (Webpack/Vite with CSS Modules support):

1. Copy `src/components/NewsFeed.jsx` and `src/styles/NewsFeed.module.css` into your project.
2. Import and render:
   ```jsx
   import NewsFeed from "./components/NewsFeed";

   function Dashboard() {
     return (
       <div>
         {/* other widgets */}
         <NewsFeed />
       </div>
     );
   }
   ```
3. Ensure your build system handles `.module.css` files with CSS Modules enabled.
4. The `/api/news` endpoint must be reachable from the browser (either co-hosted or proxied).

### Backend integration

The Express proxy in `server/` can be:

- **Run standalone** as a sidecar service on its own port.
- **Mounted as middleware** in an existing Express app:
  ```js
  const { fetchAllSources } = require("./media-module/server/sources");
  const apicache = require("apicache");

  app.get("/api/news", apicache.middleware("20 minutes"), async (req, res) => {
    try {
      const articles = await fetchAllSources();
      res.json({ ok: true, articles });
    } catch {
      res.status(502).json({ ok: false, articles: [] });
    }
  });
  ```

---

## Configuration & Customisation

### Changing the upstream sources

Edit `server/sources.js`. Each source is an independent async function. To add a new source:

1. Write a fetch function that returns an array of normalised article objects:
   ```js
   async function fetchMySource() {
     const { data } = await axios.get("https://example.com/api", { timeout: 8000 });
     return data.map(item => normalise({
       title: item.headline,
       url: item.link,
       source: "My Source",
       publishedAt: item.date,
       summary: item.excerpt,
     }));
   }
   ```
2. Add it to the `Promise.allSettled` array in `fetchAllSources()`.

### Adding an RSS feed

RSS feeds are one-liners using the existing helper:

```js
fetchRSSFeed("https://example.com/feed.xml", "Example News")
```

Add this call to the `Promise.allSettled` array in `fetchAllSources()`.

### Normalised article shape

Every source must return objects matching this shape:

```ts
{
  title: string;        // Headline text
  url: string;          // Link to full article
  source: string;       // Display name (e.g., "BBC World")
  publishedAt: string;  // ISO 8601 date string (nullable)
  summary: string;      // Short description (can be empty)
}
```

### Adjusting the cache TTL

In `server/index.js`, change the duration string:

```js
app.use("/api/news", cache("20 minutes"));  // ← adjust this value
```

Valid values: `"15 minutes"`, `"1 hour"`, `"30 seconds"`, etc.

### Changing how many headlines display

In `src/components/NewsFeed.jsx`, the slice controls the count:

```js
setArticles(json.articles.slice(0, 7));  // ← change 7 to desired count
```

### Styling overrides

All styles are scoped via CSS Modules in `src/styles/NewsFeed.module.css`. Key visual properties:

| Property | Current Value | Purpose |
|----------|--------------|---------|
| `backdrop-filter: blur()` | `10px` | Glass blur intensity |
| `.panel background` | `rgba(255,255,255,0.08)` | Panel transparency |
| `.panel max-width` | `420px` | Widget width cap |
| `.panel border-radius` | `14px` | Corner rounding |
| `-webkit-line-clamp` | `2` | Max lines for titles/summaries |

To adapt for a **light theme**, invert the rgba values (swap white for dark tones).

### Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4000` | Express server port |
| `NODE_ENV` | — | Set to `production` for optimised CSS extraction |
| `ALLOWED_ORIGINS` | (none — all origins) | Comma-separated list of allowed CORS origins for production (e.g., `https://mydashboard.com,https://staging.mydashboard.com`) |

---

## API Reference

### `GET /api/news`

Returns a JSON object with aggregated headlines from all configured sources.

**Response (200):**

```json
{
  "ok": true,
  "articles": [
    {
      "title": "SpaceX Launches Starship Flight 10",
      "url": "https://example.com/article",
      "source": "Spaceflight News",
      "publishedAt": "2026-03-02T14:30:00.000Z",
      "summary": "SpaceX successfully launched..."
    }
  ]
}
```

**Response (502 — all sources failed, no cache available):**

```json
{
  "ok": false,
  "articles": [],
  "error": "Upstream sources temporarily unavailable"
}
```

**Caching behaviour:**
- Successful responses are cached in-memory for 20 minutes.
- Subsequent requests within the TTL are served instantly from cache.
- If upstream sources fail but a cached response exists, the stale cache is served (returns 200, not 502).

---

## Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Server-side proxy** | Avoids CORS errors and protects against client-side quota exhaustion on public APIs. |
| **`helmet` middleware** | Sets security headers (X-Content-Type-Options, Strict-Transport-Security, etc.) out of the box. |
| **Rate limiting** | 60 requests per 15-minute window per IP on `/api/` — prevents abuse of the proxy as an open relay. |
| **CORS origin allow-list** | Unrestricted in dev; set `ALLOWED_ORIGINS` in production to lock down cross-origin access. |
| **`Promise.allSettled`** | Individual source resilience — one feed going down doesn't break the whole widget. |
| **`apicache` middleware** | Simple in-memory caching that doubles as a stale-fallback mechanism when upstreams fail. |
| **CSS Modules** | Scoped class names prevent collisions with host app styles. Zero risk of leaking. |
| **`esModule: false`** on css-loader | Ensures the CSS Modules export is a plain object compatible with `import styles from "..."` default-import syntax. |
| **Glassmorphism panel** | `backdrop-filter: blur(10px)` + translucent background for a modern dashboard aesthetic. |
| **Skeleton loader** | Matches final layout dimensions to eliminate layout shift during loading. |
| **Calm error state** | Low-opacity italic text instead of red banners — non-disruptive when news is secondary content. |
| **`data-module-slot` attribute** | Provides a semantic contract between the host dashboard and this module without ID coupling. |

---

## Troubleshooting

### Module doesn't render

- Verify the mount point exists in the DOM **before** the module script loads:
  ```html
  <div data-module-slot="external-news-module" id="external-news-module-root"></div>
  <script src="external-news-module.<hash>.js"></script>
  ```
- Check the browser console for the warning: `[media-module] Mount point not found.`

### "Latest updates currently unavailable" shows immediately

- The Express proxy is not running or not reachable at `/api/news`.
- In dev mode, ensure both `npm run dev:server` (port 4000) and `npm run dev:client` (port 3000) are running.
- Check the proxy config in `webpack.config.js` points to the correct backend port.

### CSS classes appear as `undefined`

- Your build system must support **CSS Modules** (files matching `*.module.css`).
- Ensure `css-loader` has `esModule: false` set in `webpack.config.js`.

### CORS errors in the browser console

- You should **never** see CORS errors because the frontend fetches from its own origin (`/api/news`), not from external APIs directly.
- If you do, check that the Webpack dev server proxy or your production reverse proxy is correctly forwarding `/api/news` to the Express server.

### Stale data after source URLs change

- Clear the cache by restarting the Express server. `apicache` stores data in-memory only — a restart purges everything.

---

## Scripts Reference

| Script | Command | Description |
|--------|---------|-------------|
| `dev:server` | `node server/index.js` | Start the Express proxy (port 4000) |
| `dev:client` | `webpack serve --mode development --open` | Start Webpack dev server with HMR (port 3000) |
| `build` | `webpack --mode production` | Production build → `dist/` |
| `start` | `node server/index.js` | Run server in production (serves `dist/` + API) |
