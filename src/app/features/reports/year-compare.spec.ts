import { Transaction } from '../../core/models/ledger';
import { compareCategories, cutOptions, monthlySeries, pctText, yearRows } from './year-compare';

let n = 0;
const tx = (date: string, amount: number, categoryId = 'groceries', type: 'expense' | 'income' = 'expense'): Transaction => ({
  id: String(++n), date, type, amount, categoryId, payer: 'dad', beneficiary: 'family', note: '', createdAt: date,
});

// 2024 年 11 月才開始記；今天是 2026-12-21
const TODAY = '2026-12-21';
const list: Transaction[] = [
  tx('2024-11-05', 2000),
  tx('2024-12-10', 2000),
  tx('2025-03-01', 1000, 'rent'),
  tx('2025-06-15', 3000),
  tx('2025-12-25', 5000),
  tx('2025-01-05', 40000, 'salary', 'income'),
  tx('2026-03-01', 3000, 'rent'),
  tx('2026-06-20', 6000),
  tx('2026-12-20', 1000),
  tx('2026-12-22', 9000), // 預記的未來帳
];
const FULL = { mode: 'full' as const, cut: '12-21' };
const YTD = { mode: 'ytd' as const, cut: '12-21' };

describe('跨年比較：每年統計', () => {
  it('新到舊列出有紀錄的年份，算出收支與結餘', () => {
    const rows = yearRows(list, FULL, TODAY);
    expect(rows.map((r) => r.year)).toEqual([2026, 2025, 2024]);
    expect(rows[1]).toMatchObject({ expense: 9000, income: 40000, balance: 31000, months: 12, count: 4 });
    expect(rows[1].peakMonth).toBe(12);
  });

  it('第一年只算開始記帳之後的月份，年增減用月平均比', () => {
    const rows = yearRows(list, FULL, TODAY);
    const y2024 = rows.find((r) => r.year === 2024)!;
    expect(y2024.months).toBe(2);
    expect(y2024.avgExpense).toBe(2000);
    expect(y2024.yoy).toBeNull();
    // 2025 月平均 750，比 2024 的 2000 少 62.5%
    expect(rows[1].yoy).toBeCloseTo(750 / 2000 - 1);
  });

  it('同期只算每年 1/1 到截止日', () => {
    const rows = yearRows(list, YTD, TODAY);
    expect(rows.find((r) => r.year === 2025)!.expense).toBe(4000); // 12/25 那筆不算
    expect(rows[0].expense).toBe(10000); // 12/22 那筆不算
    expect(rows[0].yoy).toBeCloseTo(10000 / 4000 - 1);
  });

  it('沒有紀錄時回傳空陣列', () => {
    expect(yearRows([], FULL, TODAY)).toEqual([]);
  });
});

describe('跨年比較：每月對照與分類', () => {
  it('每月數字：還沒開始記的月份是 null；同期只到截止月', () => {
    const s2024 = monthlySeries(list, 2024, 'expense', FULL, TODAY);
    expect(s2024).toHaveLength(12);
    expect(s2024.slice(9)).toEqual([null, 2000, 2000]);
    const s2025 = monthlySeries(list, 2025, 'balance', { mode: 'ytd', cut: '06-30' }, TODAY);
    expect(s2025).toEqual([40000, 0, -1000, 0, 0, -3000]);
  });

  it('分類依差多少排序，新增的分類比例是 null', () => {
    const cats = compareCategories(list, 2025, 2026, FULL);
    expect(cats.map((c) => [c.name, c.a, c.b])).toEqual([
      ['買菜', 8000, 16000],
      ['房租', 1000, 3000],
    ]);
    expect(cats[1].rate).toBeCloseTo(2);
    expect(compareCategories(list, 2024, 2025, FULL).find((c) => c.name === '房租')!.rate).toBeNull();
  });

  it('同期的截止日選項只列今年已經過完的季底', () => {
    expect(cutOptions('2026-12-21').map((c) => c.label)).toEqual(['今天（12/21）', '9 月底', '6 月底', '3 月底']);
    expect(cutOptions('2026-05-02').map((c) => c.short)).toEqual(['1/1–5/2', '1–3 月']);
    expect(pctText(0.125)).toBe('+13%');
    expect(pctText(-0.5)).toBe('−50%');
  });
});
