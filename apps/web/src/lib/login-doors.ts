import { BriefcaseBusiness, Users } from "lucide-react";

/** Alamat kedua halaman masuk. Jenis akunnya tetap ditentukan server, bukan halaman ini. */
export const loginDoors = { member: "/portal/masuk", internal: "/app/masuk" } as const;

/** Dipakai kedua halaman, supaya urutan dan namanya tidak pernah berbeda. */
export const loginTabs = [
  { to: loginDoors.member, label: "Member / Klien", icon: Users },
  { to: loginDoors.internal, label: "Tim & Konsultan", icon: BriefcaseBusiness },
] as const;

/** Penanda dari `LoginTabs` di riwayat browser. */
export const cameFromTab = (state: unknown): boolean =>
  typeof state === "object" && state !== null && "fromTab" in state && state.fromTab === true;
