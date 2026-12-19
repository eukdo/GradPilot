"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");
const { normalizeShortcut, shortcutLabel, createSettings, DEFAULT_SHORTCUT } = require("../shortcut");

test("shortcuts need a real modifier and one key", () => {
  assert.equal(normalizeShortcut("ctrl+alt+m"), "Control+Alt+M");
  assert.equal(normalizeShortcut(DEFAULT_SHORTCUT), DEFAULT_SHORTCUT);
  assert.equal(normalizeShortcut("Alt+F2"), "Alt+F2");
  assert.equal(normalizeShortcut("Shift+Space"), null);
  assert.equal(normalizeShortcut("M"), null);
  assert.equal(normalizeShortcut("Ctrl+Hyper+M"), null);
  assert.equal(normalizeShortcut("Ctrl+Alt+Enterr"), null);
  assert.equal(normalizeShortcut(42), null);
});

test("labels read the Windows way", () => {
  assert.equal(shortcutLabel("CommandOrControl+Alt+M", "win32"), "Ctrl+Alt+M");
  assert.equal(shortcutLabel("Super+Shift+Y", "win32"), "Win+Shift+Y");
  assert.equal(shortcutLabel("", "win32"), "");
});

test("settings survive a restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mk-"));
  createSettings(dir).set("shortcut", "Alt+F2");
  assert.equal(createSettings(dir).get("shortcut", "x"), "Alt+F2");
  assert.equal(createSettings(dir).get("missing", "x"), "x");
});
