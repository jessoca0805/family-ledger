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

/** 預設群組與順序 */
export const DEFAULT_GROUPS: CategoryGroup[] = [
  ...['居住', '飲食', '生活', BABY_GROUP, '其他'].map((name) => ({ name, type: 'expense' as const })),
  { name: '收入', type: 'income' },
];

const UNKNOWN: Category = { id: 'unknown', name: '未分類', icon: '❔', type: 'expense', group: '其他' };

/**
 * 使用者的分類修改：改過名稱／圖示的內建分類，加上自訂分類（id 以 custom- 開頭）。
 * 由 LedgerStore 從同步資料寫入；這裡用 signal，讓 categoryById 的呼叫端在分類變動時自動更新。
 */
const edits = signal<Category[]>([]);
export const setCategoryEdits = (list: Category[]): void => edits.set(list);

/** 目前所有分類：內建（套用修改）＋自訂 */
export const allCategories = computed<Category[]>(() => {
  const changed = new Map(edits().map((c) => [c.id, c]));
  const builtIn = CATEGORIES.map((c) => {
    const e = changed.get(c.id);
    return e ? { ...c, name: e.name, icon: e.icon, hidden: e.hidden } : c;
  });
  return [...builtIn, ...edits().filter((c) => c.id.startsWith('custom-'))];
});
const byId = computed(() => new Map(allCategories().map((c) => [c.id, c])));

const groups = signal<CategoryGroup[]>(DEFAULT_GROUPS);
export const setCategoryGroups = (list: CategoryGroup[]): void => groups.set(list);

/** 記一筆選單用：某收支類型的群組（依順序）與底下還在用的分類；新群組即使是空的也會列出 */
export const groupedCategories = (type: TxType): { name: string; items: Category[] }[] =>
  groups()
    .filter((g) => g.type === type)
    .map((g) => ({
      name: g.name,
      items: allCategories().filter((c) => c.type === type && c.group === g.name && !c.hidden),
    }));

export const categoryById = (id: string): Category => byId().get(id) ?? UNKNOWN;
export const isBabyCategory = (id: string): boolean => categoryById(id).group === BABY_GROUP;
