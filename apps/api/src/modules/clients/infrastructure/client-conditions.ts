/**
 * Syarat SQL tentang keadaan klien, untuk modul lain. `c` adalah tabel `clients`. Hanya membaca;
 * modul lain tidak perlu mengenal tahap dan arsip.
 */

const STILL_OPEN = `c.archived_at IS NULL
  AND c.crm_stage_id NOT IN ('stage-completed', 'stage-lost')`;
/** Boleh mendapat proyek pra-assessment: Layak, tidak terarsip, dan belum berakhir (Q-47). */
export const READY_FOR_ASSESSMENT = `c.qualification = 'qualified' AND ${STILL_OPEN}`;
/** Masih berjalan, tetapi kelayakannya belum dinilai atau dinilai tidak layak. */
export const NOT_YET_QUALIFIED = `c.qualification <> 'qualified' AND ${STILL_OPEN}`;

/** Tidak lanjut atau terarsip: proyeknya diberi tanda dan ditutup manual (Q-51). */
export const CLIENT_IS_CLOSED = `(c.archived_at IS NOT NULL OR c.crm_stage_id = 'stage-lost')`;
