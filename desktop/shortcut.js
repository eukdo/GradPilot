// Quick-launch shortcut and small app settings kept in the user's app data
// folder (settings.json). Pure helpers here; main.js does the registering.
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_SHORTCUT = "CommandOrControl+Alt+M";
const MODIFIERS = ["CommandOrControl", "Control", "Ctrl", "Alt", "Shift", "Super", "Command", "Cmd", "Option", "AltGr", "Meta"];
const KEY = /^([A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|Space|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|Plus|[`\-=\[\];',./\\])$/;

/**
 * An Electron accelerator a student may pick: at least one modifier other
 * than Shift alone, then one key. Returns the normalized string or null.
 */
function normalizeShortcut(input) {
  if (typeof input !== "string") return null;
  const parts = input.split("+").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 4) return null;
  const key = parts.pop();
  const k = key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1);
  if (!KEY.test(k)) return null;
  const mods = [];
  for (const p of parts) {
    const m = MODIFIERS.find((x) => x.toLowerCase() === p.toLowerCase());
    if (!m) return null;
    const canon = m === "Ctrl" ? "Control" : m === "Cmd" ? "Command" : m;
    if (!mods.includes(canon)) mods.push(canon);
  }
  if (!mods.some((m) => m !== "Shift")) return null;
  return [...mods, k].join("+");
}

/** How the shortcut reads on Windows: CommandOrControl+Alt+M → Ctrl+Alt+M. */
function shortcutLabel(acc, platform = process.platform) {
  if (!acc) return "";
  const mac = platform === "darwin";
  return acc
    .split("+")
    .map((p) =>
      p === "CommandOrControl" ? (mac ? "⌘" : "Ctrl") : p === "Control" ? "Ctrl" : p === "Super" ? "Win" : p,
    )
    .join("+");
}

function createSettings(dir) {
  const file = path.join(dir, "settings.json");
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8")) || {};
  } catch {}
  return {
    get: (key, fallback) => (key in data ? data[key] : fallback),
    set(key, value) {
      data[key] = value;
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify(data, null, 2));
      } catch {}
    },
  };
}

module.exports = { DEFAULT_SHORTCUT, normalizeShortcut, shortcutLabel, createSettings };
