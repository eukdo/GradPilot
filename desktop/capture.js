// Read-only page capture, run inside every frame of a school window.
// Returns visible tables as rows of cell text plus the page text, so the
// web app can sort attendance or other records. It never clicks or submits.
"use strict";

const CAPTURE_SCRIPT = `(() => {
  const clean = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const tables = [];
  for (const t of document.querySelectorAll("table")) {
    if (!visible(t) || t.querySelector("table")) continue;
    const rows = [];
    for (const tr of t.rows) {
      const cells = [...tr.cells].map((c) => clean(c.innerText));
      if (cells.some(Boolean)) rows.push(cells);
      if (rows.length >= 400) break;
    }
    if (rows.length >= 2) tables.push(rows);
    if (tables.length >= 30) break;
  }
  // Grid widgets that are not <table>: rows marked with role="row".
  const gridRows = [];
  for (const r of document.querySelectorAll('[role="row"]')) {
    if (!visible(r)) continue;
    const cells = [...r.querySelectorAll('[role="gridcell"],[role="cell"],[role="columnheader"]')].map((c) => clean(c.innerText));
    if (cells.some(Boolean)) gridRows.push(cells);
    if (gridRows.length >= 400) break;
  }
  if (gridRows.length >= 2) tables.push(gridRows);
  return {
    title: document.title,
    url: location.href,
    tables,
    text: (document.body ? document.body.innerText : "").slice(0, 20000),
  };
})()`;

/** Run the capture in every frame and merge the results. */
async function capturePage(webContents) {
  const frames = webContents.mainFrame.framesInSubtree;
  const parts = [];
  for (const f of frames) {
    try {
      const r = await f.executeJavaScript(CAPTURE_SCRIPT);
      if (r) parts.push(r);
    } catch {
      // Frames that are gone or blank are skipped.
    }
  }
  const top = parts[0] || { title: "", url: webContents.getURL() };
  return {
    title: webContents.getTitle() || top.title,
    url: webContents.getURL(),
    capturedAt: new Date().toISOString(),
    tables: parts.flatMap((p) => p.tables || []).slice(0, 40),
    text: parts
      .map((p) => p.text || "")
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 40000),
  };
}

module.exports = { CAPTURE_SCRIPT, capturePage };
