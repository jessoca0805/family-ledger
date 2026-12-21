import { Issue, ISSUE_KINDS, ISSUE_STATUSES, IssueKind, IssueStatus } from '../../core/models/issue';

export type KindFilter = IssueKind | 'all';
export type StatusFilter = IssueStatus | 'all';
export type IssueSort = 'new' | 'old' | 'kind' | 'status';

export interface IssueQuery {
  q: string;
  kind: KindFilter;
  status: StatusFilter;
}

export const ISSUE_SORTS: { id: IssueSort; label: string }[] = [
  { id: 'new', label: '最新' },
  { id: 'old', label: '最舊' },
  { id: 'kind', label: '類型' },
  { id: 'status', label: '狀態' },
];

export const ISSUES_PER_PAGE = 10;

/** 搜尋字比對標題和內容，不分大小寫 */
export function matchesText(i: Issue, q: string): boolean {
  const needle = q.trim().toLowerCase();
  return !needle || `${i.title}\n${i.detail}`.toLowerCase().includes(needle);
}

export function filterIssues(list: readonly Issue[], query: IssueQuery): Issue[] {
  return list.filter(
    (i) =>
      matchesText(i, query.q) &&
      (query.kind === 'all' || i.kind === query.kind) &&
      (query.status === 'all' || i.status === query.status),
  );
}

const newestFirst = (a: Issue, b: Issue) => b.createdAt.localeCompare(a.createdAt);
const rank = <T extends { id: string }>(order: readonly T[], id: string) => {
  const n = order.findIndex((x) => x.id === id);
  return n < 0 ? order.length : n;
};

/** 類型、狀態相同時，新的在前 */
export function sortIssues(list: readonly Issue[], sort: IssueSort): Issue[] {
  const cmp: Record<IssueSort, (a: Issue, b: Issue) => number> = {
    new: newestFirst,
    old: (a, b) => a.createdAt.localeCompare(b.createdAt),
    kind: (a, b) => rank(ISSUE_KINDS, a.kind) - rank(ISSUE_KINDS, b.kind) || newestFirst(a, b),
    status: (a, b) => rank(ISSUE_STATUSES, a.status) - rank(ISSUE_STATUSES, b.status) || newestFirst(a, b),
  };
  return [...list].sort(cmp[sort]);
}

export interface PageSlice<T> {
  items: T[];
  /** 目前第幾頁（從 1 開始，超過最後一頁會被拉回來） */
  page: number;
  pages: number;
  total: number;
  /** 「第 1–10 筆，共 23 筆」 */
  range: string;
}

export function paginate<T>(list: readonly T[], page: number, per = ISSUES_PER_PAGE): PageSlice<T> {
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / per));
  const p = Math.min(Math.max(1, page), pages);
  const start = (p - 1) * per;
  const items = list.slice(start, start + per);
  const range = total ? `第 ${start + 1}–${start + items.length} 筆，共 ${total} 筆` : '共 0 筆';
  return { items, page: p, pages, total, range };
}

/** 某一筆在第幾頁；找不到回傳 1 */
export function pageOf<T>(list: readonly T[], match: (x: T) => boolean, per = ISSUES_PER_PAGE): number {
  const n = list.findIndex(match);
  return n < 0 ? 1 : Math.floor(n / per) + 1;
}

/** 把搜尋到的字切出來，好標亮；不分大小寫 */
export function highlight(text: string, q: string): { text: string; hit: boolean }[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [{ text, hit: false }];
  const parts: { text: string; hit: boolean }[] = [];
  const lower = text.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false });
    parts.push({ text: text.slice(at, at + needle.length), hit: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts.length ? parts : [{ text, hit: false }];
}
