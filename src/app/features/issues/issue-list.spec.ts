import { Issue } from '../../core/models/issue';
import { filterIssues, highlight, pageOf, paginate, sortIssues, timelineOf } from './issue-list';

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
  it('回報日：正排舊到新、倒排新到舊', () => {
    expect(ids(sortIssues(list, 'created'))).toBe('adbec');
    expect(ids(sortIssues(list, 'created', 'desc'))).toBe('cebda');
  });

  it('類型依 壞掉了→不好用→想要有→看不懂→想更好看，同類舊的在前', () => {
    expect(ids(sortIssues(list, 'kind'))).toBe('dbaec');
    expect(ids(sortIssues(list, 'kind', 'desc'))).toBe('ceadb');
  });

  it('狀態依 還沒處理→處理中→修好了，同狀態舊的在前', () => {
    expect(ids(sortIssues(list, 'status'))).toBe('dcbae');
    expect(ids(sortIssues(list, 'status', 'desc'))).toBe('aebdc');
  });

  it('完成日：還沒修好的不管正排倒排都在最後', () => {
    const xs = [
      make('p', 1, { status: 'fixed', fixedAt: '2026-12-05T10:00:00.000Z' }),
      make('q', 2),
      make('r', 3, { status: 'fixed', fixedAt: '2026-12-04T10:00:00.000Z' }),
    ];
    expect(ids(sortIssues(xs, 'fixed'))).toBe('rpq');
    expect(ids(sortIssues(xs, 'fixed', 'desc'))).toBe('prq');
  });

  it('頁面依 首頁→記帳→托育→報表→設定，沒指定的永遠在最後', () => {
    const xs = [make('p', 1, { page: 'settings' }), make('q', 2), make('r', 3, { page: 'home' }), make('s', 4, { page: 'childcare' })];
    expect(ids(sortIssues(xs, 'page'))).toBe('rspq');
    expect(ids(sortIssues(xs, 'page', 'desc'))).toBe('psrq');
  });

  it('待辦依還剩幾件', () => {
    const left: Record<string, number> = { a: 2, b: 0, c: 1, d: 0, e: 3 };
    expect(ids(sortIssues(list, 'todo', 'asc', (i) => left[i.id]))).toBe('dbcae');
    expect(ids(sortIssues(list, 'todo', 'desc', (i) => left[i.id]))).toBe('eacdb');
  });

  it('不改動原本的陣列', () => {
    const before = ids(list);
    sortIssues(list, 'created', 'desc');
    expect(ids(list)).toBe(before);
  });
});

describe('測試回報：經過', () => {
  it('照時間排：回報、開始處理、完成的待辦、修好了（回報後幾天）', () => {
    const i = make('x', 10, {
      status: 'fixed', startedAt: '2026-12-11T10:00:00.000Z', fixedAt: '2026-12-13T10:00:00.000Z',
    });
    const ev = timelineOf(i, [
      { text: '還沒做的', done: false },
      { text: '修按鈕', done: true, doneAt: '2026-12-12T10:00:00.000Z' },
    ]);
    expect(ev.map((e) => e.text)).toEqual(['回報了這個問題', '開始處理', '完成待辦：修按鈕', '完成，標成修好了（回報後 3 天）']);
  });

  it('沒修好就不顯示完成；同一天修好寫回報當天', () => {
    expect(timelineOf(make('y', 10), []).map((e) => e.text)).toEqual(['回報了這個問題']);
    const same = make('z', 10, { status: 'fixed', fixedAt: '2026-12-10T11:00:00.000Z' });
    expect(timelineOf(same, []).at(-1)?.text).toBe('完成，標成修好了（回報當天）');
  });
});

describe('測試回報清單：分頁', () => {
  const nums = Array.from({ length: 23 }, (_, i) => i + 1);

  it('每頁 10 筆，顯示目前範圍', () => {
    const p = paginate(nums, 1);
    expect(p.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(p.pages).toBe(3);
    expect(p.range).toBe('這一頁 10 筆（第 1–10 筆，共 23 筆）');
    expect(p.start).toBe(1);
    expect(paginate(nums, 3).range).toBe('這一頁 3 筆（第 21–23 筆，共 23 筆）');
    expect(paginate(nums, 3).start).toBe(21);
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
