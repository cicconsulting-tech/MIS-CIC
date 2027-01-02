type Options = {
  base: string;
  version: string;
  request?: (input: URL, init: RequestInit) => Promise<Response>;
  timeoutMs?: number;
};
export const PRIVATE_READS: readonly string[];
export const PRIVATE_WRITES: readonly string[];
export function containmentProblems(options: Options): Promise<string[]>;
export function operationalProblems(options: Options): Promise<string[]>;
