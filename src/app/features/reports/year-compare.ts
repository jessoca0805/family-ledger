import { categoryById } from '../../core/data/categories';
import { Transaction } from '../../core/models/ledger';

/** 全年：每年 1–12 月；同期：每年都只算到同一個月日（例如 12/21） */
export type YearMode = 'full' | 'ytd';
export type YearMetric = 'expense' | 'income' | 'balance';

export interface YearWindow {
  mode: YearMode;
  /** 同期的截止月日 MM-DD（含當天） */
  cut: string;
}

export interface YearRow {
  year: number;
  income: number;
  expense: number;
  balance: number;
  /** 這一年在範圍內有幾個月（第一年、今年可能不滿 12 個月） */
  months: number;
  /** 月平均支出 */
  avgExpense: number;
  /** 跟前一年比（月平均支出），沒有前一年時是 null */
  yoy: number | null;
  /** 支出最多的月份（1–12） */
  peakMonth: number | null;
  peakAmount: number;
  count: number;
}

export interface CutOption {
  id: string;
  cut: string;
  label: string;
  /** 用在標題的短字，例如「1/1–12/21」、「1–9 月」 */
  short: string;
}

export interface CategoryDiff {
  id: string;
  icon: string;
  name: string;
  a: number;
  b: number;
  diff: number;
  /** 變化比例；a 是 0 時是 null（新增的分類） */
  rate: number | null;
}

const monthNum = (date: string) => Number(date.slice(5, 7));
const yearNum = (date: string) => Number(date.slice(0, 4));

export const inWindow = (date: string, w: YearWindow): boolean => w.mode === 'full' || date.slice(5) <= w.cut;

/** 同期可以選的截止日：今天，以及今年已經過完的季底 */
export function cutOptions(today: string): CutOption[] {
  const m = monthNum(today);
  const d = Number(today.slice(8, 10));
  const list: CutOption[] = [{ id: 'today', cut: today.slice(5), label: `今天（${m}/${d}）`, short: `1/1–${m}/${d}` }];
  for (const q of [
    { m: 9, cut: '09-30' },
    { m: 6, cut: '06-30' },
    { m: 3, cut: '03-31' },
  ]) {
    if (q.m < m) list.push({ id: String(q.m), cut: q.cut, label: `${q.m} 月底`, short: `1–${q.m} 月` });
  }
  return list;
}

/** 某一年在範圍內的月份區間 [start, end]（1–12） */
function monthSpan(year: number, first: string, today: string, w: YearWindow): [number, number] {
  const start = year === yearNum(first) ? monthNum(first) : 1;
  let end = year === yearNum(today) ? monthNum(today) : 12;
  if (w.mode === 'ytd') end = Math.min(end, monthNum(`0000-${w.cut}`));
  return [start, end];
}

/** 每一年的收支統計（新到舊），只列出範圍內有紀錄的年份 */
export function yearRows(list: Transaction[], w: YearWindow, today: string): YearRow[] {
  if (!list.length) return [];
  const first = list.reduce((m, t) => (t.date < m ? t.date : m), list[0].date);
  const byYear = new Map<number, { income: number; expense: number; count: number; monthly: number[] }>();
  for (const t of list) {
    if (!inWindow(t.date, w)) continue;
    const y = yearNum(t.date);
    let row = byYear.get(y);
    if (!row) {
      row = { income: 0, expense: 0, count: 0, monthly: Array(12).fill(0) };
      byYear.set(y, row);
    }
    row.count++;
    if (t.type === 'income') row.income += t.amount;
    else {
      row.expense += t.amount;
      row.monthly[monthNum(t.date) - 1] += t.amount;
    }
  }
  const rows = [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, r]) => {
      const [start, end] = monthSpan(year, first, today, w);
      const months = Math.max(1, end - start + 1);
      const peak = Math.max(...r.monthly);
      return {
        year,
        income: r.income,
        expense: r.expense,
        balance: r.income - r.expense,
        months,
        avgExpense: r.expense / months,
        yoy: null as number | null,
        peakMonth: peak > 0 ? r.monthly.indexOf(peak) + 1 : null,
        peakAmount: peak,
        count: r.count,
      };
    });
  for (const row of rows) {
    const prev = rows.find((r) => r.year === row.year - 1);
    row.yoy = prev && prev.avgExpense ? row.avgExpense / prev.avgExpense - 1 : null;
  }
  return rows;
}

/**
 * 某一年每個月的數字（給每月對照圖）。
 * 全年是 12 個；同期只到截止的月份。還沒開始記或還沒到的月份是 null。
 */
export function monthlySeries(
  list: Transaction[],
  year: number,
  metric: YearMetric,
  w: YearWindow,
  today: string,
): (number | null)[] {
  const count = w.mode === 'ytd' ? monthNum(`0000-${w.cut}`) : 12;
  const first = list.reduce((m, t) => (t.date < m ? t.date : m), list[0]?.date ?? today);
  const [start, end] = monthSpan(year, first, today, w);
  const inc = Array(12).fill(0);
  const exp = Array(12).fill(0);
  for (const t of list) {
    if (yearNum(t.date) !== year || !inWindow(t.date, w)) continue;
    (t.type === 'income' ? inc : exp)[monthNum(t.date) - 1] += t.amount;
  }
  return Array.from({ length: count }, (_, i) => {
    if (i + 1 < start || i + 1 > end) return null;
    return metric === 'expense' ? exp[i] : metric === 'income' ? inc[i] : inc[i] - exp[i];
  });
}

/** 兩年的支出分類比較，依「差多少」排序 */
export function compareCategories(list: Transaction[], a: number, b: number, w: YearWindow): CategoryDiff[] {
  const map = new Map<string, { a: number; b: number }>();
  for (const t of list) {
    if (t.type !== 'expense' || !inWindow(t.date, w)) continue;
    const y = yearNum(t.date);
    if (y !== a && y !== b) continue;
    const row = map.get(t.categoryId) ?? { a: 0, b: 0 };
    if (y === a) row.a += t.amount;
    if (y === b) row.b += t.amount;
    map.set(t.categoryId, row);
  }
  return [...map.entries()]
    .map(([id, v]) => {
      const c = categoryById(id);
      return { id, icon: c.icon, name: c.name, a: v.a, b: v.b, diff: v.b - v.a, rate: v.a ? (v.b - v.a) / v.a : null };
    })
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || y.b - x.b);
}

/** +12% / −8% */
export const pctText = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n * 100))}%`;
