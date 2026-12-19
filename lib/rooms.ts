"use client";
import { useCallback, useEffect, useState } from "react";

/** Lecture rooms the owner typed in, by course code. Kept on this device. */
const KEY = "makhakgi.rooms";

function read(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function useRooms() {
  const [rooms, setRooms] = useState<Record<string, string>>({});
  useEffect(() => setRooms(read()), []);
  const setRoom = useCallback((code: string, room: string) => {
    const next = { ...read() };
    const v = room.trim().slice(0, 40);
    if (v) next[code] = v;
    else delete next[code];
    localStorage.setItem(KEY, JSON.stringify(next));
    setRooms(next);
  }, []);
  return { rooms, setRoom };
}
