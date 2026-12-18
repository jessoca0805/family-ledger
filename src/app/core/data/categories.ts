import { Category } from '../models/ledger';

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

const UNKNOWN: Category = { id: 'unknown', name: '未分類', icon: '❔', type: 'expense', group: '其他' };
const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export const categoryById = (id: string): Category => BY_ID.get(id) ?? UNKNOWN;
export const isBabyCategory = (id: string): boolean => categoryById(id).group === BABY_GROUP;
