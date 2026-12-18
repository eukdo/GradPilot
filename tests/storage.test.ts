import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { sample, emptyData } from "./transcript";
import { guestTransfer } from "../lib/guestTransfer";
import { checkPassword, loginAddress } from "../lib/accountId";
import {
  backup,
  readLocal,
  restore,
  writeLocal,
  normalize,
} from "../lib/cloudData";
import { Sync, Conflict, type Remote } from "../lib/cloudSync";
import type { Data } from "../lib/types";

describe("workspace storage", () => {
  it("keeps the account version of conflicting grades and imports each plan once", () => {
    const existing = {
      ...emptyData,
      courses: [{ ...sample.courses[0], grade: "W" }],
    };
    const merged = guestTransfer(existing, sample, false);
    expect(merged.data.courses[0].grade).toBe("W");
    expect(merged.conflicts).toBe(1);
    expect(merged.added).toBe(sample.courses.length - 1);
    expect(existing.courses).toHaveLength(1);
    expect(guestTransfer(merged.data, sample, false)).toMatchObject({
      added: 0,
      plans: 0,
    });
    expect(guestTransfer(emptyData, sample, true).data).toEqual(
      normalize(sample),
    );
  });
  it("accepts only normalized private IDs and a bounded password length", () => {
    expect(loginAddress(" Pilot_01 ")).toBe(
      "pilot_01@accounts.gradpilot.invalid",
    );
    for (const v of ["ab", "501203", "xx@school.test", "four words", "-id0"])
      expect(() => loginAddress(v)).toThrow();
    expect(() => checkPassword("x".repeat(11))).toThrow();
    expect(() => checkPassword("x".repeat(12))).not.toThrow();
    expect(() => checkPassword("한".repeat(25))).toThrow();
  });
  it("reads guest records and ignores legacy sample data", () => {
    const memory = new Map<string, string>();
    const store = {
      setItem: (k: string, v: string) => memory.set(k, v),
      getItem: (k: string) => memory.get(k) ?? null,
      removeItem: (k: string) => memory.delete(k),
    };
    expect(readLocal(store, "guest")).toBeNull();
    // Records saved before the rename are read, then moved on the next save.
    memory.set(
      "gradpilot.v1.guest",
      backup(sample, false).replace('"makhakgi"', '"gradpilot"'),
    );
    expect(readLocal(store, "guest")).toEqual(normalize(sample));
    writeLocal(store, "guest", emptyData);
    expect(memory.has("gradpilot.v1.guest")).toBe(false);
    expect(memory.has("makhakgi.v1.guest")).toBe(true);
    writeLocal(store, "guest", emptyData);
    store.setItem("gradpilot.v1.demo", backup(sample, true));
    expect(readLocal(store, "guest")).toEqual(emptyData);
  });
  it("rejects corrupt, incompatible or wrong-mode backups", () => {
    const json = backup(sample, true);
    expect(restore(json, true)).toEqual(sample);
    expect(() => restore(json, false)).toThrow();
    expect(() => restore("{", false)).toThrow();
    expect(() => normalize({ ...sample, active: "absent" })).toThrow();
    expect(() =>
      normalize({
        ...sample,
        courses: [...sample.courses, ...sample.courses],
      }),
    ).toThrow();
    expect(() =>
      normalize({
        ...sample,
        courses: [{ ...sample.courses[0], grade: "invalid" }],
      }),
    ).toThrow();
    expect(normalize({ ...sample, unexpected: "private" })).not.toHaveProperty(
      "unexpected",
    );
  });
  it("serializes writes, keeps the newest edit and handles network failures", async () => {
    const write = vi.fn(async (_value: Data, revision: number) => revision + 1);
    const remote: Remote = {
      read: async () => ({ data: null, revision: 0 }),
      write,
    };
    const sync = new Sync(remote, vi.fn());
    expect(sync.save(emptyData)).toBe(false);
    await sync.refresh();
    sync.save(emptyData);
    sync.save({ ...emptyData, target: 2 });
    sync.save(sample);
    await vi.waitFor(() => expect(sync.state).toBe("synced"));
    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenLastCalledWith(sample, 1);
    write.mockRejectedValueOnce(new Error("offline"));
    sync.save(emptyData);
    await vi.waitFor(() => expect(sync.state).toBe("failed"));
    await sync.flush();
    expect(sync.state).toBe("synced");
    expect(write).toHaveBeenLastCalledWith(emptyData, 2);
  });
  it("does not silently discard edits or leak stale responses across sessions", async () => {
    const notify = vi.fn();
    const sync = new Sync(
      {
        read: async () => ({ data: sample, revision: 1 }),
        write: async () => {
          throw new Conflict();
        },
      },
      notify,
    );
    await sync.refresh();
    sync.save(emptyData);
    await vi.waitFor(() => expect(sync.state).toBe("conflict"));
    expect(sync.save(emptyData)).toBe(false);
    await sync.refresh();
    expect(sync.state).toBe("conflict");
    await sync.refresh(true);
    expect(sync.state).toBe("synced");
    notify.mockClear();
    const pending = sync.refresh(true);
    sync.close();
    await pending;
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith("loading", undefined);
  });
});

it("enforces the SQL migration for two users, anonymous access, stale edits and account deletion", async () => {
  const db = new PGlite();
  const a = "11ba0afe-d1da-4350-b0e0-7b452c42a000";
  const b = "11ba0afe-d1da-4350-b0e0-7b452c42b111";
  const sql = readFileSync(
    new URL(
      "../supabase/migrations/20261216000100_workspaces.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const payload = JSON.stringify(emptyData);
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create schema auth;
      grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql stable as
       $$ select current_setting('test.sub')::uuid $$;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      ${sql}
      set role anon;
    `);
    await expect(db.query("select * from public.workspaces")).rejects.toThrow(
      /permission denied/,
    );
    await db.exec(`set role authenticated; set test.sub='${a}'`);
    const insert =
      "insert into public.workspaces(user_id,payload) values ($1,$2)";
    await expect(db.query(insert, [b, payload])).rejects.toThrow(
      /row-level security/,
    );
    await db.query(insert, [a, payload]);
    const update =
      "update public.workspaces set payload=$1 where user_id=$2 and revision=1 returning revision";
    expect((await db.query(update, [payload, a])).rows).toEqual([
      { revision: 2 },
    ]);
    expect((await db.query(update, [payload, a])).rows).toEqual([]);
    await db.exec(`set test.sub='${b}'`);
    expect(
      (await db.query("select * from public.workspaces")).rows,
    ).toHaveLength(0);
    await db.query(insert, [b, payload]);
    expect(
      (
        await db.query(
          "update public.workspaces set payload=$1 returning user_id",
          [payload],
        )
      ).rows,
    ).toEqual([{ user_id: b }]);
    await expect(
      db.query("update public.workspaces set user_id=$1", [a]),
    ).rejects.toThrow(/permission denied/);
    await db.exec(`reset role; delete from auth.users where id='${b}'`);
    expect(
      (await db.query("select user_id from public.workspaces")).rows,
    ).toEqual([{ user_id: a }]);
  } finally {
    await db.close();
  }
}, 30000);
