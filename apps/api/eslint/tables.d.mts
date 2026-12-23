export const TABLES: Readonly<
  Record<
    string,
    {
      readonly owns: readonly string[];
      readonly reads: readonly string[];
      readonly writes: readonly string[];
    }
  >
>;
