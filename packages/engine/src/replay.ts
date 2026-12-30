/** A stable (sorted-keys) JSON stringify, so key order never affects the hash. */
function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

// biome-ignore lint/suspicious/noExplicitAny: recursively re-shapes arbitrary JSON-like state.
function sortKeys(value: any): any {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = sortKeys(value[key]);
        return acc;
      }, {});
  }
  return value;
}

/** A short, deterministic hash (FNV-1a) of a game state, for replay tests. */
export function hashState(state: unknown): string {
  const json = stableStringify(state);
  let hash = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
