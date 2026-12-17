import type { SupabaseClient } from "@supabase/supabase-js";
import type { Data } from "./types";
import { normalize } from "./cloudData";

export type Remote = {
  read(): Promise<{ data: Data | null; revision: number }>;
  write(data: Data, revision: number): Promise<number>;
};

export class Conflict extends Error {}

export function accountRemote(db: SupabaseClient, userId: string): Remote {
  return {
    async read() {
      const response = await db
        .from("workspaces")
        .select("payload,revision")
        .eq("user_id", userId)
        .maybeSingle();
      if (response.error) throw response.error;
      const row = response.data;
      if (!row) {
        // An account removed from another device also has no workspace.
        const { data, error } = await db.auth.getUser();
        if (
          error?.code === "user_not_found" ||
          error?.code === "session_not_found"
        ) {
          const snapshot = await db.auth.getSession();
          if (snapshot.data.session?.user.id === userId)
            await db.auth.signOut({ scope: "local" });
        }
        if (error || data.user?.id !== userId)
          throw new Error("로그인 상태 확인 필요");
      }
      return row
        ? { data: normalize(row.payload), revision: row.revision }
        : { data: null, revision: 0 };
    },
    async write(payload, revision) {
      const table = db.from("workspaces");
      const query =
        revision === 0
          ? table.insert({ user_id: userId, payload })
          : table
              .update({ payload })
              .eq("user_id", userId)
              .eq("revision", revision);
      const { data, error } = await query.select("revision").maybeSingle();
      if (error?.code === "23505") throw new Conflict();
      if (error) throw error;
      if (!data) throw new Conflict();
      return data.revision;
    },
  };
}

export type SyncState =
  "loading" | "unavailable" | "pending" | "failed" | "conflict" | "synced";
export const syncLabel: Record<SyncState, string> = {
  loading: "불러오는 중",
  unavailable: "불러오기 실패",
  pending: "동기화 중",
  failed: "동기화 실패",
  conflict: "변경 충돌",
  synced: "동기화 완료",
};

// Only one write per session may be in flight. Coalesce later edits into one
// subsequent snapshot and never overwrite an intervening remote revision.
export class Sync {
  private alive = true;
  private latest?: Data;
  private revision = -1;
  private writing = false;
  private reading = false;
  state: SyncState = "loading";
  constructor(
    private remote: Remote,
    private notify: (state: SyncState, data?: Data | null) => void,
  ) {}
  private update(state: SyncState, data?: Data | null) {
    this.state = state;
    if (this.alive) this.notify(state, data);
  }
  close() {
    this.alive = false;
  }
  async refresh(discard = false) {
    if (
      !this.alive ||
      this.reading ||
      this.writing ||
      (this.latest && !discard)
    )
      return;
    this.reading = true;
    const before = this.revision;
    if (discard) this.update("loading");
    try {
      const { data, revision } = await this.remote.read();
      if (
        !this.alive ||
        (!discard && (this.latest || before !== this.revision))
      )
        return;
      if (discard || this.revision !== revision) {
        this.latest = undefined;
        this.revision = revision;
        this.update("synced", data);
      } else this.update("synced");
    } catch {
      if (discard || this.revision === -1) this.update("unavailable");
    } finally {
      this.reading = false;
    }
  }
  save(data: Data) {
    if (
      !this.alive ||
      this.revision < 0 ||
      this.state === "conflict" ||
      this.state === "loading" ||
      this.state === "unavailable"
    )
      return false;
    this.latest = data;
    void this.flush();
    return true;
  }
  async flush() {
    if (
      !this.alive ||
      this.writing ||
      !this.latest ||
      this.state === "conflict" ||
      this.state === "loading"
    )
      return;
    this.writing = true;
    this.update("pending");
    try {
      while (this.latest && this.alive) {
        const next: Data = this.latest;
        this.revision = await this.remote.write(next, this.revision);
        if (this.latest === next) this.latest = undefined;
      }
      this.update("synced");
    } catch (error) {
      this.update(error instanceof Conflict ? "conflict" : "failed");
    } finally {
      this.writing = false;
    }
  }
}
