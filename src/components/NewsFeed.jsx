import React, { useEffect, useState } from "react";
import styles from "../styles/NewsFeed.module.css";

/* ──────────────────── Skeleton Loader ──────────────────── */
function SkeletonLoader() {
  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>Latest Headlines</h2>
      <ul className={styles.list}>
        {Array.from({ length: 5 }).map((_, i) => (
          <li key={i} className={styles.skeletonItem}>
            <div className={styles.skeletonLine} style={{ width: "85%" }} />
            <div className={styles.skeletonLine} style={{ width: "55%" }} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ──────────────────── Calm Error State ─────────────────── */
function ErrorFallback() {
  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>Latest Headlines</h2>
      <p className={styles.errorText}>
        Latest updates currently unavailable.
      </p>
    </div>
  );
}

/* ──────────────────── Main Component ──────────────────── */
export default function NewsFeed() {
  const [articles, setArticles] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | data | error

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch("/api/news");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();

        if (!cancelled) {
          if (json.articles && json.articles.length > 0) {
            setArticles(json.articles.slice(0, 7));
            setStatus("data");
          } else {
            setStatus("error");
          }
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  /* ── Render gates ─────────────────────────────────────── */
  if (status === "loading") return <SkeletonLoader />;
  if (status === "error") return <ErrorFallback />;

  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>Latest Headlines</h2>
      <ul className={styles.list}>
        {articles.map((a, i) => (
          <li key={i} className={styles.item}>
            <a
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.link}
              title={a.title}
            >
              <span className={styles.title}>{a.title}</span>
            </a>
            {a.summary && (
              <p className={styles.summary}>{a.summary}</p>
            )}
            <span className={styles.meta}>
              {a.source}
              {a.publishedAt &&
                ` · ${new Date(a.publishedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
