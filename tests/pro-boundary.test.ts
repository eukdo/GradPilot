import { beforeAll, describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { isOwner, serverGate } from "@/lib/server/gate";
import { runPro } from "@/lib/server/pro";
import { sample } from "./transcript";

// Server computations must never ship to the browser: the browser bundle is
// everything reachable from these entries through value (non-type) imports.
const root = resolve(".");
const entries = [
  "app/page.tsx",
  "app/layout.tsx",
  ...readdirSync("components", { recursive: true })
    .map(String)
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => "components/" + f),
].filter((f) => /\.tsx?$/.test(f));

function resolveImport(from: string, spec: string) {
  const base = spec.startsWith("@/")
    ? join(root, spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(from), spec)
      : null;
  if (!base) return null;
  for (const ext of ["", ".ts", ".tsx", ".mjs", "/index.ts", "/index.tsx"])
    if (
      existsSync(base + ext) &&
      !base.endsWith("/") &&
      /\.(tsx?|mjs)$/.test(base + ext)
    )
      return base + ext;
  return null;
}

function clientGraph() {
  const seen = new Set<string>();
  const stack = entries.map((f) => join(root, f));
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    const specs = [
      ...text.matchAll(/^\s*import\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gms),
      ...text.matchAll(/^\s*export\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gms),
      ...text.matchAll(/import\(\s*"([^"]+)"\s*\)/g),
      ...text.matchAll(/^\s*import\s+"([^"]+)"/gm),
    ].map((m) => m[1]);
    for (const spec of specs) {
      const next = resolveImport(file, spec);
      if (next) stack.push(next);
    }
  }
  return [...seen].map((f) => relative(root, f).replaceAll("\\", "/"));
}

describe("Pro boundary", () => {
  it("keeps Pro computations out of the browser bundle", () => {
    const files = clientGraph();
    expect(files).toContain("lib/recommender.ts");
    expect(files.filter((f) => f.startsWith("lib/server/"))).toEqual([]);
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/from "pdf-lib"/);
      expect(text, f).not.toMatch(
        /export function (design|advise|buildReport)\b/,
      );
    }
  });

  const request = (token?: string) =>
    new Request("http://x/api/pro", {
      method: "POST",
      headers: token ? { Authorization: "Bearer " + token } : {},
    });
  const token = "a".repeat(40);

  it("opens everything when there are no accounts", async () => {
    expect(await serverGate(request(), false)).toBeNull();
  });

  it("asks the server, not the browser, whether the member is signed in", async () => {
    expect(await serverGate(request(), true, async () => true)).toBe(401);
    expect(await serverGate(request("short"), true, async () => true)).toBe(401);
    expect(await serverGate(request(token), true, async () => true)).toBeNull();
    expect(await serverGate(request(token), true, async () => false)).toBe(401);
    expect(await serverGate(request(token), true, async () => undefined)).toBe(
      503,
    );
  });
});

describe("Pro computations", () => {
  // The report reads fonts that this script copies (pnpm build runs it too).
  beforeAll(() => import("../scripts/prepare-import.mjs"));

  it("answers the advisor", async () => {
    const out = await runPro({
      action: "advisor",
      data: sample,
      question: "재수강 후보",
    });
    expect(out).toHaveProperty("json.answer");
  });

  it("compares every plan", async () => {
    const out = (await runPro({ action: "compare", data: sample })) as {
      json: { id: string; current: number }[];
    };
    expect(out.json.map((r) => r.id)).toEqual(sample.plans.map((p) => p.id));
  });

  it("designs a plan from validated options", async () => {
    const out = (await runPro({
      action: "design",
      data: sample,
      options: {
        start: { year: 2027, term: "1학기" },
        count: 1,
        limit: 15,
        useGrades: false,
        interests: [],
        extend: false,
        timetable: { mode: "practice", notices: [["bad"]] },
      },
    })) as {
      json: {
        drafts: { chosen: unknown[]; plan: { semesters: unknown[] } }[];
      };
    };
    const [first] = out.json.drafts;
    expect(first.chosen.length).toBe(1);
    expect(JSON.parse(JSON.stringify(first)).plan.semesters.length).toBe(1);
  });

  it("builds the PDF report on the server", async () => {
    const out = (await runPro({
      action: "report",
      data: sample,
      project: false,
    })) as {
      pdf: Uint8Array;
    };
    expect(Buffer.from(out.pdf.slice(0, 5)).toString()).toBe("%PDF-");
  });

  it("rejects malformed requests", async () => {
    await expect(
      runPro({ action: "design", data: sample, options: {} }),
    ).rejects.toThrow();
    await expect(
      runPro({ action: "report", data: { profile: 1 }, project: true }),
    ).rejects.toThrow();
    await expect(runPro({ action: "nope", data: sample })).rejects.toThrow();
  });
});

describe("owner-only access", () => {
  const owner = { id: "AAAA-1", email: "mine@accounts.gradpilot.invalid" };
  const other = { id: "bbbb-2", email: "someone@accounts.gradpilot.invalid" };
  it("lets any account in when no owner is set", () => {
    expect(isOwner(other, undefined)).toBe(true);
    expect(isOwner(other, " ")).toBe(true);
  });
  it("matches the owner by login ID or user id", () => {
    expect(isOwner(owner, "mine")).toBe(true);
    expect(isOwner(owner, "x, aaaa-1")).toBe(true);
    expect(isOwner(other, "mine,aaaa-1")).toBe(false);
  });
});
