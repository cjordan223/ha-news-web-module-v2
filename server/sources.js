const axios = require("axios");
const { parse } = require("rss-to-json");

/* ─── Helpers ──────────────────────────────────────────── */

/** Normalise every source into { title, url, source, publishedAt, summary } */
function normalise(raw) {
  return {
    title: (raw.title || "").trim(),
    url: (raw.url || raw.link || "").trim(),
    source: (raw.source || "").trim(),
    publishedAt: raw.publishedAt || raw.published || null,
    summary: (raw.summary || "").trim(),
  };
}

/* ─── Source: Spaceflight News API (no auth) ────────────── */
async function fetchSpaceflightNews() {
  const { data } = await axios.get(
    "https://api.spaceflightnewsapi.net/v4/articles/?limit=7&ordering=-published_at",
    { timeout: 8000 }
  );
  return (data.results || []).map((a) =>
    normalise({
      title: a.title,
      url: a.url,
      source: "Spaceflight News",
      publishedAt: a.published_at,
      summary: a.summary,
    })
  );
}

/* ─── Source: Hacker News (Firebase, no auth) ───────────── */
async function fetchHackerNews() {
  const { data: ids } = await axios.get(
    "https://hacker-news.firebaseio.com/v0/topstories.json",
    { timeout: 8000 }
  );
  const top = ids.slice(0, 7);
  const stories = await Promise.all(
    top.map((id) =>
      axios
        .get(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
          timeout: 8000,
        })
        .then((r) => r.data)
    )
  );
  return stories.filter(Boolean).map((s) =>
    normalise({
      title: s.title,
      url: s.url || `https://news.ycombinator.com/item?id=${s.id}`,
      source: "Hacker News",
      publishedAt: s.time ? new Date(s.time * 1000).toISOString() : null,
      summary: "",
    })
  );
}

/* ─── Source: RSS Feed (BBC World) ──────────────────────── */
async function fetchRSSFeed(feedUrl, sourceName) {
  const rss = await parse(feedUrl);
  return (rss.items || []).slice(0, 7).map((item) =>
    normalise({
      title: item.title,
      url: item.link,
      source: sourceName,
      publishedAt: item.published || item.created,
      summary: item.description || "",
    })
  );
}

/* ─── Aggregator ──────────────────────────────────────── */

/**
 *  Fetch all sources in parallel with individual resilience.
 *  Any single source failure is swallowed so the rest still return.
 */
async function fetchAllSources() {
  const results = await Promise.allSettled([
    fetchSpaceflightNews(),
    fetchHackerNews(),
    fetchRSSFeed("https://feeds.bbci.co.uk/news/world/rss.xml", "BBC World"),
  ]);

  const articles = results
    .filter((r) => r.status === "fulfilled")
    .flatMap((r) => r.value);

  if (articles.length === 0) {
    throw new Error("Every upstream source failed");
  }

  // Sort newest-first, then cap at 20 articles total
  articles.sort(
    (a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0)
  );
  return articles.slice(0, 20);
}

module.exports = { fetchAllSources };
