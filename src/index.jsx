import React from "react";
import { createRoot } from "react-dom/client";
import NewsFeed from "./components/NewsFeed";

/**
 *  Mount into the dashboard slot:
 *    <div data-module-slot="external-news-module" id="external-news-module-root"></div>
 *
 *  Falls back to #external-news-module-root for standalone / dev use.
 */
const container =
  document.querySelector('[data-module-slot="external-news-module"]') ||
  document.getElementById("external-news-module-root");

if (container) {
  createRoot(container).render(<NewsFeed />);
} else {
  console.warn(
    "[media-module] Mount point not found. " +
      'Add <div data-module-slot="external-news-module" id="external-news-module-root"></div> to your page.'
  );
}
