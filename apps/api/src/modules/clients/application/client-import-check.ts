import type { ClientImportKey, ClientImportResult, ClientImportRow } from "@cic/contracts";
import type { ClientDetails } from "../domain/client";
import { OPTION_SETS, type OptionField } from "../domain/selection";
import { FIRST_STAGE } from "../domain/stages";
import { EMPTY_DETAILS } from "./create-client";

/** Kolom berkas yang berisi kode pilihan, dan isian klien yang ditujunya. */
export const IMPORT_OPTIONS = {
  sectorCode: "sectorOptionId",
  ownershipCode: "ownershipOptionId",
  legalFormCode: "legalFormOptionId",
  businessAgeCode: "businessAgeOptionId",
} as const satisfies Partial<Record<ClientImportKey, OptionField>>;
export const IMPORT_OPTION_KEYS = Object.keys(IMPORT_OPTIONS) as (keyof typeof IMPORT_OPTIONS)[];

type Lookup = ReadonlyMap<string, { id: string; isActive: boolean }>;
export type ClientImportReferences = {
  /** Kuncinya `kelompok:kode`. */
  options: Lookup;
  sources: Lookup;
  cities: ReadonlySet<string>;
  /** Klien yang memakai salah satu nomor WA di potongan ini, termasuk yang terarsip. */
  samePhone: readonly {
    id: string;
    phoneE164: string;
    code: string;
    businessName: string;
    isArchived: boolean;
  }[];
};

/** Nama yang sama walau huruf besar dan spasinya berbeda. */
const sameName = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

type Checked = { result: ClientImportResult; details: ClientDetails | null; inUse: boolean };

/**
 * Memeriksa satu baris terhadap isi database. Nomor WA dan nama usaha yang sama adalah kemungkinan
 * duplikat, bukan bukti kliennya sama: barisnya dilewati dan dilaporkan, tanpa mengubah atau
 * menggabungkan data yang ada. `earlier` memuat baris sebelumnya di permintaan
 * yang sama.
 */
export function checkClientImportRow(
  row: ClientImportRow,
  references: ClientImportReferences,
  earlier: Map<string, Set<string>>,
): Checked {
  const issues: ClientImportResult["issues"] = [];
  const add = (field: ClientImportKey, message: string) => issues.push({ field, message });
  const pick = (field: ClientImportKey, found: { id: string; isActive: boolean } | undefined) => {
    if (!found) add(field, "Kode ini tidak ditemukan.");
    else if (!found.isActive) add(field, "Kode ini sudah nonaktif.");
    return found?.id ?? null;
  };

  const name = sameName(row.businessName);
  const owners = references.samePhone.filter(({ phoneE164 }) => phoneE164 === row.ownerPhoneE164);
  const inUse = owners.length > 0;
  const names = earlier.get(row.ownerPhoneE164) ?? new Set<string>();
  const isRepeated = names.has(name);
  const isSharedInFile = names.size > 0;
  earlier.set(row.ownerPhoneE164, names.add(name));

  // Diperiksa sebelum kode pilihan: berkas lama tetap aman dikirim ulang walau pilihannya nonaktif.
  const existing = owners.find(({ businessName }) => sameName(businessName) === name);
  if (existing && !isRepeated)
    return {
      result: {
        status: existing.isArchived ? "archived" : "exists",
        code: existing.code,
        issues: [
          {
            field: "ownerPhoneE164",
            message: `Kemungkinan duplikat dari ${existing.code}. Dilewati; data yang ada tidak diubah.`,
          },
        ],
      },
      details: null,
      inUse,
    };

  if (isRepeated) add("businessName", "Usaha dan nomor WA ini berulang di dalam berkas.");
  else if (!row.allowSamePhone && inUse)
    add(
      "ownerPhoneE164",
      `Nomor WA ini dipakai klien ${owners[0]?.code}. Isi "ya" di wa_sama_disetujui bila usahanya memang berbeda.`,
    );
  else if (!row.allowSamePhone && isSharedInFile)
    add(
      "ownerPhoneE164",
      'Nomor WA ini dipakai usaha lain di berkas. Isi "ya" di wa_sama_disetujui bila memang berbeda.',
    );
  if (row.originStage !== null && row.originStage !== FIRST_STAGE)
    add(
      "originStage",
      "Klien historis di tahap ini belum bisa diimpor. Klien baru selalu mulai di Lead masuk.",
    );

  const options: Partial<Record<OptionField, string | null>> = {};
  for (const key of IMPORT_OPTION_KEYS) {
    const code = row[key];
    const field = IMPORT_OPTIONS[key];
    if (code !== null)
      options[field] = pick(key, references.options.get(`${OPTION_SETS[field]}:${code}`));
  }
  const intakeSourceId =
    row.sourceCode === null ? null : pick("sourceCode", references.sources.get(row.sourceCode));
  if (row.cityCode !== null && !references.cities.has(row.cityCode))
    add("cityCode", "Kode kota tidak ditemukan.");

  if (issues.length > 0)
    return { result: { status: "failed", code: null, issues }, details: null, inUse };
  return {
    result: { status: "ready", code: null, issues: [] },
    details: {
      ...EMPTY_DETAILS,
      ...options,
      businessName: row.businessName,
      ownerName: row.ownerName,
      ownerPhoneE164: row.ownerPhoneE164,
      ownerPosition: row.ownerPosition,
      cityCode: row.cityCode,
      employeeCount: row.employeeCount,
      branchCount: row.branchCount,
      intakeSourceId,
    },
    inUse,
  };
}
