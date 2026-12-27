/**
 * Syarat SQL tentang keadaan klien, untuk modul lain. `c` adalah tabel `clients`. Hanya membaca;
 * modul lain tidak perlu mengenal tahap dan arsip.
 */

/** Boleh mendapat proyek pra-assessment: Layak, tidak terarsip, dan belum berakhir (Q-47). */
export const READY_FOR_ASSESSMENT = `c.qualification = 'qualified' AND c.archived_at IS NULL
  AND c.crm_stage_id NOT IN ('stage-completed', 'stage-lost')`;

/** Tidak lanjut atau terarsip: proyeknya diberi tanda dan ditutup manual (Q-51). */
export const CLIENT_IS_CLOSED = `(c.archived_at IS NOT NULL OR c.crm_stage_id = 'stage-lost')`;
