import { Issue } from '../../core/models/issue';
import { filterIssues, highlight, pageOf, paginate, sortIssues } from './issue-list';

const make = (id: string, day: number, patch: Partial<Issue> = {}): Issue => ({
  id, title: `問題 ${id}`, kind: 'ux', page: '', detail: '', shots: [], status: 'open',
  createdAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`, ...patch,
});

const list: Issue[] = [
  make('a', 10, { kind: 'idea', status: 'fixed', title: '想要預算提醒' }),
  make('b', 12, { kind: 'bug', status: 'doing', detail: '鍵盤擋住金額' }),
  make('c', 14, { kind: 'look', status: 'open', title: 'Dark mode 深色模式' }),
  make('d', 11, { kind: 'bug', status: 'open' }),
  make('e', 13, { kind: 'confused', status: 'fixed' }),
];
const ids = (xs: Issue[]) => xs.map((i) => i.id).join('');

describe('測試回報清單：篩選', () => {
  it('搜尋字比對標題和內容，不分大小寫', () => {
    expect(ids(filterIssues(list, { q: '鍵盤', kind: 'all', status: 'all' }))).toBe('b');
    expect(ids(filterIssues(list, { q: ' dark ', kind: 'all', status: 'all' }))).toBe('c');
    expect(filterIssues(list, { q: '', kind: 'all', status: 'all' })).toHaveLength(5);
  });

  it('類型和狀態可以一起篩', () => {
    expect(ids(filterIssues(list, { q: '', kind: 'bug', status: 'all' }))).toBe('bd');
    expect(ids(filterIssues(list, { q: '', kind: 'bug', status: 'open' }))).toBe('d');
    expect(filterIssues(list, { q: '沒有這個字', kind: 'all', status: 'all' })).toHaveLength(0);
  });
});

describe('測試回報清單：排序', () => {
  it('最新、最舊依記錄時間', () => {
    expect(ids(sortIssues(list, 'new'))).toBe('cebda');
    expect(ids(sortIssues(list, 'old'))).toBe('adbec');
  });

  it('類型依 壞掉了→不好用→想要有→看不懂→想更好看，同類新的在前', () => {
    expect(ids(sortIssues(list, 'kind'))).toBe('bdaec');
  });

  it('狀態依 還沒處理→處理中→修好了，同狀態新的在前', () => {
    expect(ids(sortIssues(list, 'status'))).toBe('cdbea');
  });

  it('不改動原本的陣列', () => {
    const before = ids(list);
    sortIssues(list, 'old');
    expect(ids(list)).toBe(before);
  });
});

describe('測試回報清單：分頁', () => {
  const nums = Array.from({ length: 23 }, (_, i) => i + 1);

  it('每頁 10 筆，顯示目前範圍', () => {
    const p = paginate(nums, 1);
    expect(p.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(p.pages).toBe(3);
    expect(p.range).toBe('第 1–10 筆，共 23 筆');
    expect(paginate(nums, 3).range).toBe('第 21–23 筆，共 23 筆');
  });

  it('頁數超出範圍會被拉回來', () => {
    expect(paginate(nums, 9).page).toBe(3);
    expect(paginate(nums, 0).page).toBe(1);
    const empty = paginate([], 2);
    expect(empty).toMatchObject({ page: 1, pages: 1, total: 0, range: '共 0 筆', items: [] });
  });

  it('找得到某一筆在第幾頁', () => {
    expect(pageOf(nums, (n) => n === 10)).toBe(1);
    expect(pageOf(nums, (n) => n === 11)).toBe(2);
    expect(pageOf(nums, (n) => n === 99)).toBe(1);
  });
});

describe('測試回報清單：標亮搜尋字', () => {
  it('切出每個相符的地方，保留原本大小寫', () => {
    expect(highlight('Dark 模式 dark', 'DARK')).toEqual([
      { text: 'Dark', hit: true },
      { text: ' 模式 ', hit: false },
      { text: 'dark', hit: true },
    ]);
  });

  it('沒有搜尋字或沒找到時整段原樣', () => {
    expect(highlight('補助', '')).toEqual([{ text: '補助', hit: false }]);
    expect(highlight('補助', '鍵盤')).toEqual([{ text: '補助', hit: false }]);
  });
});
