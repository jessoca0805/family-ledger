import { BOOK_ICONS } from '../models/ledger';
import { SUBSIDY_ICONS, SUBSIDY_KINDS } from '../models/childcare';
import { CATEGORIES, CATEGORY_ICONS } from './categories';
import { ICON_GROUPS, ICON_LIST, iconOf, openmojiCode, openmojiSrc, searchIcons } from './icons';

describe('book icons (OpenMoji)', () => {
  it('至少 150 個圖示、沒有重複，每個分類都有', () => {
    expect(ICON_LIST.length).toBeGreaterThanOrEqual(150);
    expect(new Set(ICON_LIST.map((i) => i.emoji)).size).toBe(ICON_LIST.length);
    for (const g of ICON_GROUPS) expect(ICON_LIST.some((i) => i.group === g.id), g.label).toBe(true);
  });

  it('原本的 16 個帳本圖示都在新清單裡（舊帳本不用重選）', () => {
    for (const e of BOOK_ICONS) expect(iconOf(e), e).toBeTruthy();
  });

  it('內建分類、原本的分類圖示、補助類型的圖示都畫得出 OpenMoji', () => {
    const all = [...CATEGORIES.map((c) => c.icon), ...CATEGORY_ICONS, ...SUBSIDY_ICONS, ...SUBSIDY_KINDS.map((k) => k.icon), '❔'];
    for (const e of all) expect(openmojiSrc(e), e).not.toBeNull();
  });

  it('檔名不含 FE0F；有沒有 FE0F 都對得到', () => {
    expect(openmojiCode('✈️')).toBe('2708');
    expect(openmojiSrc('✈')).toBe('openmoji/2708.svg');
    expect(openmojiSrc('🦖')).toBeNull();
  });

  it('可以用中文名字或其他說法搜尋，也可以篩分類', () => {
    const car = searchIcons('車').map((i) => i.name);
    expect(car).toEqual(expect.arrayContaining(['汽車', '機車', '腳踏車', '火車']));
    expect(searchIcons('寵物').map((i) => i.name)).toEqual(expect.arrayContaining(['狗', '貓']));
    expect(searchIcons('', 'money').every((i) => i.group === 'money')).toBe(true);
    expect(searchIcons('沒有這種東西')).toEqual([]);
  });
});
