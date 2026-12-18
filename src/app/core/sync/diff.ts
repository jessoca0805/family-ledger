/** 一次儲存要送到雲端的變更：新增或修改的項目、被刪掉的 id */
export interface ListDiff<T> {
  upserts: T[];
  deletes: string[];
}

/**
 * 比較同一份清單改動前後，只挑出真正有變的項目。
 * 這樣爸媽同時記不同筆帳時，各自只寫自己動到的那筆，不會互相覆蓋整份清單。
 */
export function diffList<T extends { id: string }>(prev: readonly T[], next: readonly T[]): ListDiff<T> {
  const before = new Map(prev.map((item) => [item.id, item]));
  const upserts: T[] = [];
  for (const item of next) {
    const old = before.get(item.id);
    before.delete(item.id);
    if (old !== item && stableJson(old) !== stableJson(item)) upserts.push(item);
  }
  return { upserts, deletes: [...before.keys()] };
}

/** 欄位順序不同、或值為 undefined 的欄位，都視為相同內容 */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>)
            .filter(([, x]) => x !== undefined)
            .sort(([a], [b]) => a.localeCompare(b)),
        )
      : v,
  );
}
