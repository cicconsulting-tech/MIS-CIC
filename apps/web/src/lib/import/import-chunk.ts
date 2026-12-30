export type ImportChunk<Row> = { dryRun: boolean; take: () => Row[] };

/**
 * Baris dibaca lewat fungsi yang langsung dikosongkan, supaya data orang di dalamnya tidak tertinggal
 * di cache mutasi setelah dialog ditutup.
 */
export const sendChunkWith =
  <Row, Result>(mutateAsync: (chunk: ImportChunk<Row>) => Promise<Result>) =>
  (dryRun: boolean, rows: Row[]): Promise<Result> => {
    let held = rows;
    const take = () => {
      const taken = held;
      held = [];
      return taken;
    };
    return mutateAsync({ dryRun, take });
  };
