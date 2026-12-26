import { useState } from "react";

function readIds(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Pemanggil memakai key React per akun agar state di memori juga mengikuti akun. */
export function useReadNotes(accountId: string) {
  const key = `cic:whats-new:read:v1:${accountId}`;
  const [read, setRead] = useState(() => new Set(readIds(key)));

  function markRead(ids: readonly string[]) {
    const next = new Set([...readIds(key), ...read, ...ids]);
    setRead(next);
    try {
      window.localStorage.setItem(key, JSON.stringify([...next]));
    } catch {
      // Status tetap berlaku di memori selama fitur ini terpasang untuk akun tersebut.
    }
  }

  return { read, markRead };
}
