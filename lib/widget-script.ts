// The Scriptable (free iOS app) script the user pastes to get a Home or Lock
// Screen widget. The app fills in the personal data URL before copying.

export function widgetScript(url: string) {
  return SCRIPT.replace("__URL__", JSON.stringify(url));
}

const SCRIPT = String.raw`// 막학기 위젯 · Scriptable
// 홈 화면(작게·중간·크게)과 잠금 화면(직사각형·한 줄·원형) 모두 지원해요.
const URL_ = __URL__;
const BLUE = new Color("#2f6bff"), RED = new Color("#ff5b5b");
const fm = FileManager.local();
const cache = fm.joinPath(fm.documentsDirectory(), "makhakgi-widget.json");

async function load() {
  try {
    const r = new Request(URL_);
    r.timeoutInterval = 10;
    const d = await r.loadJSON();
    if (d.error) throw new Error(d.error);
    fm.writeString(cache, JSON.stringify(d));
    return d;
  } catch (e) {
    if (fm.fileExists(cache)) return { ...JSON.parse(fm.readString(cache)), stale: true };
    return { error: String(e.message || e) };
  }
}

const dday = (n) => (n === 0 ? "D-day" : "D-" + n);
function soon(c) {
  if (c.running) return "수업 중 · ~" + c.end;
  if (c.minutes < 60) return c.minutes + "분 뒤 " + c.start;
  return c.when + " " + c.start;
}
// Minutes left, counted from when the data was fetched.
function fresh(d) {
  if (!d.next || d.next.running) return d;
  const gone = Math.floor((Date.now() - new Date(d.updated).getTime()) / 60000);
  const minutes = d.next.minutes - gone;
  return { ...d, next: { ...d.next, minutes, running: minutes <= 0 } };
}

function text(stack, s, size, opts = {}) {
  const t = stack.addText(s);
  t.font = opts.bold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  if (opts.color) t.textColor = opts.color;
  if (opts.dim) t.textOpacity = 0.6;
  t.lineLimit = opts.lines || 1;
  return t;
}

function lock(w, d, family) {
  const c = d.next, x = d.deadlines[0];
  if (family === "accessoryInline") {
    w.addText(c ? soon(c) + " " + c.name : x ? dday(x.left) + " " + x.title : "막학기");
    return;
  }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const s = w.addStack();
    s.layoutVertically();
    s.centerAlignContent();
    if (c) {
      text(s, c.running ? "수업" : c.when === "오늘" ? "오늘" : c.when, 10, { dim: true });
      text(s, c.running ? "중" : c.start, 13, { bold: true });
    } else if (x) {
      text(s, "마감", 10, { dim: true });
      text(s, dday(x.left), 13, { bold: true });
    } else text(s, "-", 14);
    return;
  }
  // accessoryRectangular
  if (c) {
    text(w, soon(c), 12, { bold: true });
    text(w, c.name, 13);
  }
  if (x) text(w, dday(x.left) + " " + x.title, c ? 11 : 13, { dim: !!c, lines: c ? 1 : 2 });
  if (!c && !x) text(w, "다가오는 일정이 없어요", 12);
}

function home(w, d, family) {
  w.setPadding(14, 14, 14, 14);
  const big = family !== "small";
  const head = w.addStack();
  text(head, "다음 수업", 11, { bold: true, color: BLUE });
  head.addSpacer();
  if (d.stale) text(head, "오프라인", 10, { dim: true });
  w.addSpacer(4);
  const c = d.next;
  if (c) {
    text(w, c.name, big ? 17 : 15, { bold: true, lines: 2 });
    text(w, soon(c) + (big && !c.running ? " – " + c.end : ""), 12, { dim: true });
  } else text(w, "이번 주 수업이 없어요", 13, { dim: true });
  w.addSpacer(big ? 10 : 6);
  text(w, "가까운 마감", 11, { bold: true, color: RED });
  w.addSpacer(3);
  const n = family === "large" ? 6 : big ? 2 : 1;
  const list = d.deadlines.slice(0, n);
  if (!list.length) text(w, "다가오는 마감이 없어요", 12, { dim: true });
  for (const x of list) {
    const row = w.addStack();
    row.spacing = 6;
    text(row, dday(x.left), 12, { bold: true, color: x.left <= 1 ? RED : undefined });
    text(row, x.title, 12, { lines: big ? 1 : 2 });
  }
  w.addSpacer();
  if (d.deadlines[0]) w.url = d.deadlines[0].url;
}

const raw = await load();
const w = new ListWidget();
const family = config.widgetFamily || "medium";
if (raw.error) {
  text(w, "막학기 위젯", 12, { bold: true });
  text(w, raw.error, 11, { dim: true, lines: 3 });
} else {
  const d = fresh(raw);
  if (family.startsWith("accessory")) lock(w, d, family);
  else home(w, d, family);
  // Refresh around the next class change, at most every 15 minutes.
  const c = d.next;
  const mins = c && !c.running && c.minutes > 15 ? Math.min(c.minutes, 60) : 15;
  w.refreshAfterDate = new Date(Date.now() + mins * 60000);
}
if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
`;
