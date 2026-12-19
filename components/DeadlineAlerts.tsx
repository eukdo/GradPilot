"use client";
// Desktop app settings for deadline reminders and the quick-launch shortcut.
// Everything here stays on this PC.
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Bell, Keyboard, Plus, Trash2 } from "lucide-react";
import { desktop, type ShortcutState } from "@/lib/desktop";
import { useNotices } from "@/lib/use-notices";
import { daysUntil, seoulToday } from "@/lib/notices";
import {
  collectDeadlines,
  dateLabel,
  dLabel,
  KINDS,
  readMine,
  readSettings,
  STAGES,
  writeMine,
  writeSettings,
  type AlertSettings,
  type MyDeadline,
} from "@/lib/deadline-alerts";

const stageLabel = (d: number) => (d === 0 ? "당일" : `${d}일 전`);

/** Electron accelerator from a key press, or null while only modifiers are down. */
export function acceleratorOf(e: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">) {
  if (["Control", "Alt", "Shift", "Meta", "OS"].includes(e.key)) return null;
  const mods = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(
    Boolean,
  ) as string[];
  let key = "";
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.key)) key = e.key;
  else if (e.key === " ") key = "Space";
  else if (e.key.startsWith("Arrow")) key = e.key.slice(5);
  else if (["Home", "End", "PageUp", "PageDown", "Insert", "Delete", "Tab", "Backspace"].includes(e.key)) key = e.key;
  if (!key) return null;
  return [...mods, key].join("+");
}

export function DeadlineAlerts() {
  const [settings, setSettings] = useState<AlertSettings | null>(null);
  const [mine, setMine] = useState<MyDeadline[]>([]);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [sc, setSc] = useState<ShortcutState | null>(null);
  const [recording, setRecording] = useState(false);
  const [scError, setScError] = useState("");
  const { notices } = useNotices();
  useEffect(() => {
    setSettings(readSettings());
    setMine(readMine());
    desktop()?.shortcut?.().then(setSc);
  }, []);
  const today = seoulToday();
  const soon = useMemo(() => collectDeadlines(notices, mine, today).slice(0, 8), [notices, mine, today]);
  if (!settings) return null;

  const save = (s: AlertSettings) => {
    setSettings(s);
    writeSettings(s);
  };
  const saveMine = (m: MyDeadline[]) => {
    setMine(m);
    writeMine(m);
  };
  const toggleDay = (d: number) =>
    save({ ...settings, days: settings.days.includes(d) ? settings.days.filter((x) => x !== d) : [...settings.days, d] });
  const add = () => {
    if (!title.trim() || !date) return;
    saveMine([...mine, { id: Date.now().toString(36), title: title.trim(), date }]);
    setTitle("");
    setDate("");
  };
  const setShortcut = async (acc: string) => {
    const d = desktop();
    if (!d?.shortcut) return;
    const res = await d.shortcut(acc);
    setScError(
      res.error === "taken"
        ? "다른 프로그램이 이미 쓰는 조합이에요. 다른 키를 눌러 주세요."
        : res.error === "invalid"
          ? "Ctrl이나 Alt를 함께 눌러 주세요."
          : "",
    );
    if (!res.error) setSc(res);
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return;
    e.preventDefault();
    if (e.key === "Escape") return setRecording(false);
    const acc = acceleratorOf(e);
    if (!acc) return;
    setRecording(false);
    setShortcut(acc);
  };

  return (
    <section className="panel stack desk-alerts" id="desk-alerts">
      <div>
        <h2 className="service-head">
          <Bell size={18} /> 마감 알림
        </h2>
        <p className="muted small">
          공지에서 찾은 수강신청·등록금·장학·졸업 마감과 직접 넣은 마감을 Windows 알림으로 알려 드려요. 알림을
          누르면 해당 공지가 열려요. 앱이 트레이에 있을 때도 30분마다 확인해요.
        </p>
      </div>

      <div className="desk-alert-grid">
        <div className="stack">
          <p className="desk-label">언제 알릴까요</p>
          <div className="chips">
            {STAGES.map((d) => (
              <button key={d} aria-pressed={settings.days.includes(d)} onClick={() => toggleDay(d)}>
                {stageLabel(d)}
              </button>
            ))}
          </div>
          <p className="desk-label">무엇을 알릴까요</p>
          <div className="chips">
            {KINDS.map((k) => (
              <button
                key={k}
                aria-pressed={settings.kinds[k]}
                onClick={() => save({ ...settings, kinds: { ...settings.kinds, [k]: !settings.kinds[k] } })}
              >
                {k}
              </button>
            ))}
          </div>
          <label className="row small desk-check">
            <input
              type="checkbox"
              checked={settings.quietUntil > 0}
              onChange={(e) => save({ ...settings, quietUntil: e.target.checked ? 8 : 0 })}
            />
            아침 8시 전에는 알리지 않기
          </label>
          <div className="row wrap">
            <button
              className="btn"
              onClick={() =>
                desktop()?.notify?.("마감 알림 미리보기", "알림이 이렇게 떠요. 누르면 막학기가 열려요.")
              }
            >
              알림 시험
            </button>
          </div>
        </div>

        <div className="stack">
          <p className="desk-label">내 마감 추가</p>
          <div className="row wrap desk-add">
            <input
              aria-label="마감 이름"
              placeholder="예: 졸업논문 제출, 토익 성적 등록"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
            <input aria-label="마감 날짜" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
            <button className="btn primary" onClick={add} disabled={!title.trim() || !date}>
              <Plus /> 추가
            </button>
          </div>
          {mine.length > 0 && (
            <ul className="desk-deadlines">
              {mine
                .slice()
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((m) => {
                  const left = daysUntil(m.date, today);
                  return (
                    <li key={m.id}>
                      <span className={"desk-dday" + (left < 0 ? " past" : "")}>
                        {left < 0 ? "지남" : dLabel(left)}
                      </span>
                      <span className="grow">{m.title}</span>
                      <span className="muted small">{dateLabel(m.date)}</span>
                      <button
                        className="icon-btn"
                        aria-label={`${m.title} 지우기`}
                        onClick={() => saveMine(mine.filter((x) => x.id !== m.id))}
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}
          <p className="desk-label">30일 안의 마감</p>
          {soon.length ? (
            <ul className="desk-deadlines">
              {soon.map((d) => {
                const left = daysUntil(d.date, today);
                return (
                  <li key={d.key}>
                    <span className="desk-dday">{dLabel(left)}</span>
                    <span className="desk-kind">{d.kind}</span>
                    {d.url ? (
                      <a className="grow" href={d.url} target="_blank" rel="noreferrer">
                        {d.title}
                      </a>
                    ) : (
                      <span className="grow">{d.title}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted small">30일 안에 다가오는 마감이 없어요.</p>
          )}
        </div>
      </div>

      {sc && (
        <div className="desk-shortcut">
          <div>
            <h2 className="service-head">
              <Keyboard size={18} /> 빠른 실행
            </h2>
            <p className="muted small">
              어디서든 이 단축키를 누르면 막학기가 열리고, 한 번 더 누르면 숨겨져요. 트레이 아이콘을 눌러도 열려요.
            </p>
          </div>
          <div className="row wrap">
            <button
              className={"btn desk-keys" + (recording ? " recording" : "")}
              onClick={() => setRecording(true)}
              onKeyDown={onKey}
              onBlur={() => setRecording(false)}
            >
              {recording ? "새 조합을 누르세요 (Esc 취소)" : sc.accelerator ? sc.label : "꺼짐"}
            </button>
            {sc.accelerator && !sc.registered && <span className="small desk-warn">다른 프로그램이 쓰고 있어 작동하지 않아요</span>}
            {sc.accelerator ? (
              <button className="btn" onClick={() => setShortcut("")}>
                끄기
              </button>
            ) : (
              <button className="btn" onClick={() => setShortcut("CommandOrControl+Alt+M")}>
                Ctrl+Alt+M 쓰기
              </button>
            )}
          </div>
          {scError && <p className="small desk-warn">{scError}</p>}
        </div>
      )}
    </section>
  );
}
