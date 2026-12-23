import { computed, signal } from '@angular/core';
import { Category, CategoryGroup, TxType } from '../models/ledger';

export const BABY_GROUP = '寶寶';

/** 托嬰帳單繳費時自動使用的分類 */
export const DAYCARE_CATEGORY_ID = 'baby-daycare';
/** 補助入帳時自動使用的分類 */
export const SUBSIDY_CATEGORY_ID = 'inc-subsidy';

export const CATEGORIES: Category[] = [
  // 居住
  { id: 'rent', name: '房租', icon: '🏠', type: 'expense', group: '居住' },
  { id: 'utilities', name: '水電瓦斯', icon: '💡', type: 'expense', group: '居住' },
  { id: 'telecom', name: '網路電信', icon: '📶', type: 'expense', group: '居住' },
  // 飲食
  { id: 'groceries', name: '買菜', icon: '🥬', type: 'expense', group: '飲食' },
  { id: 'meals', name: '伙食外食', icon: '🍱', type: 'expense', group: '飲食' },
  { id: 'snacks', name: '點心飲料', icon: '☕', type: 'expense', group: '飲食' },
  // 生活
  { id: 'daily', name: '日用品', icon: '🧻', type: 'expense', group: '生活' },
  { id: 'transport', name: '交通', icon: '🚃', type: 'expense', group: '生活' },
  { id: 'clothing', name: '服飾', icon: '👕', type: 'expense', group: '生活' },
  // 寶寶
  { id: DAYCARE_CATEGORY_ID, name: '托嬰費', icon: '🏫', type: 'expense', group: BABY_GROUP },
  { id: 'baby-formula', name: '奶粉副食品', icon: '🍼', type: 'expense', group: BABY_GROUP },
  { id: 'baby-diaper', name: '尿布用品', icon: '🧷', type: 'expense', group: BABY_GROUP },
  { id: 'baby-medical', name: '疫苗健檢', icon: '🩺', type: 'expense', group: BABY_GROUP },
  { id: 'baby-clothes', name: '衣物玩具', icon: '🧸', type: 'expense', group: BABY_GROUP },
  { id: 'baby-other', name: '寶寶其他', icon: '🎀', type: 'expense', group: BABY_GROUP },
  // 其他
  { id: 'medical', name: '醫療', icon: '💊', type: 'expense', group: '其他' },
  { id: 'insurance', name: '保險', icon: '🛡️', type: 'expense', group: '其他' },
  { id: 'social', name: '交際紅包', icon: '🧧', type: 'expense', group: '其他' },
  { id: 'other', name: '其他支出', icon: '📦', type: 'expense', group: '其他' },
  // 收入
  { id: 'salary', name: '薪資', icon: '💰', type: 'income', group: '收入' },
  { id: SUBSIDY_CATEGORY_ID, name: '育兒補助', icon: '🎁', type: 'income', group: '收入' },
  { id: 'bonus', name: '獎金', icon: '🎉', type: 'income', group: '收入' },
  { id: 'inc-other', name: '其他收入', icon: '🪙', type: 'income', group: '收入' },
];

/** 分類可選的圖示 */
export const CATEGORY_ICONS = [
  '🏠', '💡', '📶', '🥬', '🍱', '☕', '🍜', '🍰', '🧻', '🚃', '🚗', '⛽', '👕', '👟', '💄', '✂️',
  '🏫', '🍼', '🧷', '🩺', '🧸', '🎀', '📚', '🎨', '💊', '🛡️', '🧧', '🎁', '🐶', '🎮', '✈️', '🎬',
  '📱', '💻', '🛒', '🧾', '💰', '🎉', '🪙', '📦',
];

/** 預設大類、順序與圖示 */
export const DEFAULT_GROUPS: CategoryGroup[] = [
  { name: '居住', icon: '🏠' },
  { name: '飲食', icon: '🍱' },
  { name: '生活', icon: '🧻' },
  { name: BABY_GROUP, icon: '🍼' },
  { name: '其他', icon: '📦' },
].map((g) => ({ ...g, type: 'expense' as const }));
DEFAULT_GROUPS.push({ name: '收入', icon: '💰', type: 'income' });

/** 每期都要繳的分類：選了會自動打開「提醒我下次繳」 */
export const RECURRING: Record<string, 'month' | 'year'> = {
  rent: 'month',
  utilities: 'month',
  telecom: 'month',
  [DAYCARE_CATEGORY_ID]: 'month',
  insurance: 'year',
};

const UNKNOWN: Category = { id: 'unknown', name: '未分類', icon: '❔', type: 'expense', group: '其他' };

/** 大類的固定 id（舊資料沒有 id：用收支類型＋原本的名稱） */
export const groupId = (g: CategoryGroup): string => g.id ?? `g-${g.type}-${g.name}`;
/** 「只記大類」的帳用這個分類 id */
export const BIG_PREFIX = 'big:';
export const bigCategoryId = (g: CategoryGroup): string => BIG_PREFIX + groupId(g);
export const isBigOnly = (categoryId: string): boolean => categoryId.startsWith(BIG_PREFIX);

/**
 * 使用者的分類修改：改過名稱／圖示／大類的內建分類，加上自訂分類（id 以 custom- 開頭）。
 * 由 LedgerStore 從同步資料寫入；這裡用 signal，讓 categoryById 的呼叫端在分類變動時自動更新。
 */
const edits = signal<Category[]>([]);
export const setCategoryEdits = (list: Category[]): void => edits.set(list);

/** 細項的順序（分類 id；沒列到的排在後面，照原本順序） */
const order = signal<string[]>([]);
export const setCategoryOrder = (list: string[]): void => order.set(list);

/** 目前所有分類：內建（套用修改）＋自訂 */
export const allCategories = computed<Category[]>(() => {
  const changed = new Map(edits().map((c) => [c.id, c]));
  const builtIn = CATEGORIES.map((c) => {
    const e = changed.get(c.id);
    return e ? { ...c, name: e.name, icon: e.icon, hidden: e.hidden, group: e.group || c.group } : c;
  });
  return [...builtIn, ...edits().filter((c) => c.id.startsWith('custom-'))];
});
const byId = computed(() => new Map(allCategories().map((c) => [c.id, c])));

const groups = signal<CategoryGroup[]>(DEFAULT_GROUPS);
export const setCategoryGroups = (list: CategoryGroup[]): void => groups.set(list);

/** 大類的圖示：舊資料沒有圖示 → 預設大類的圖示 → 第一個細項的圖示 → 📦 */
const groupIcon = (g: CategoryGroup): string =>
  g.icon ||
  DEFAULT_GROUPS.find((d) => d.type === g.type && d.name === g.name)?.icon ||
  allCategories().find((c) => c.type === g.type && c.group === g.name && !c.hidden)?.icon ||
  '📦';

export interface BigCategory {
  id: string;
  /** 只記大類時用的分類 id */
  categoryId: string;
  name: string;
  icon: string;
  type: TxType;
  items: Category[];
}

const sortByOrder = (list: Category[]): Category[] => {
  const pos = new Map(order().map((id, i) => [id, i]));
  return list
    .map((c, i) => ({ c, k: pos.get(c.id) ?? order().length + i }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.c);
};

/** 記一筆選單用：某收支類型的大類（依順序）與底下還在用的細項；新大類即使是空的也會列出 */
export const groupedCategories = (type: TxType): BigCategory[] =>
  groups()
    .filter((g) => g.type === type && !g.hidden)
    .map((g) => ({
      id: groupId(g),
      categoryId: bigCategoryId(g),
      name: g.name,
      icon: groupIcon(g),
      type: g.type,
      items: sortByOrder(allCategories().filter((c) => c.type === type && c.group === g.name && !c.hidden)),
    }));

/** 「只記大類」的帳：分類就是大類本身（大類刪掉後仍找得到原本的名稱與圖示） */
const bigOnly = (id: string): Category | undefined => {
  const g = groups().find((x) => bigCategoryId(x) === id);
  return g && { id, name: g.name, icon: groupIcon(g), type: g.type, group: g.name, hidden: g.hidden };
};

export const categoryById = (id: string): Category => byId().get(id) ?? (isBigOnly(id) ? bigOnly(id) : undefined) ?? UNKNOWN;
export const isBabyCategory = (id: string): boolean => categoryById(id).group === BABY_GROUP;
