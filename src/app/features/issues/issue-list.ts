import { Issue, ISSUE_KINDS, ISSUE_PAGES, ISSUE_STATUSES, IssueKind, IssueStatus } from '../../core/models/issue';

export type KindFilter = IssueKind | 'all';
export type StatusFilter = IssueStatus | 'all';
/** 清單可以按哪一欄排序 */
export type IssueSort = 'kind' | 'page' | 'status' | 'created' | 'fixed' | 'todo';
/** asc = 正排、desc = 倒排 */
export type SortDir = 'asc' | 'desc';

export interface IssueQuery {
  q: string;
  kind: KindFilter;
  status: StatusFilter;
}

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

const rank = <T extends { id: string }>(order: readonly T[], id: string) => {
  const n = order.findIndex((x) => x.id === id);
  return n < 0 ? order.length : n;
};

/**
 * 依某一欄排序。一樣的話照回報日舊到新。
 * 「還沒完成」（沒有完成日）和「沒指定頁面」不管正排倒排都放最後。
 * todoLeft：這個問題還剩幾件待辦（依待辦排序時用）
 */
export function sortIssues(
  list: readonly Issue[], sort: IssueSort, dir: SortDir = 'asc', todoLeft: (i: Issue) => number = () => 0,
): Issue[] {
  const sign = dir === 'desc' ? -1 : 1;
  const oldFirst = (a: Issue, b: Issue) => a.createdAt.localeCompare(b.createdAt);
  const key: Record<IssueSort, (a: Issue, b: Issue) => number> = {
    kind: (a, b) => rank(ISSUE_KINDS, a.kind) - rank(ISSUE_KINDS, b.kind),
    page: (a, b) => rank(ISSUE_PAGES, a.page) - rank(ISSUE_PAGES, b.page),
    status: (a, b) => rank(ISSUE_STATUSES, a.status) - rank(ISSUE_STATUSES, b.status),
    created: oldFirst,
    fixed: (a, b) => (a.fixedAt ?? '').localeCompare(b.fixedAt ?? ''),
    todo: (a, b) => todoLeft(a) - todoLeft(b),
  };
  const last = (i: Issue) => (sort === 'fixed' && !i.fixedAt) || (sort === 'page' && !i.page);
  return [...list].sort((a, b) => {
    if (last(a) !== last(b)) return last(a) ? 1 : -1;
    return sign * key[sort](a, b) || oldFirst(a, b);
  });
}

export interface PageSlice<T> {
  items: T[];
  /** 目前第幾頁（從 1 開始，超過最後一頁會被拉回來） */
  page: number;
  pages: number;
  total: number;
  /** 這一頁第一筆是全部的第幾筆（從 1 開始），給 No. 用 */
  start: number;
  /** 「這一頁 10 筆（第 1–10 筆，共 23 筆）」 */
  range: string;
}

export function paginate<T>(list: readonly T[], page: number, per = ISSUES_PER_PAGE): PageSlice<T> {
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / per));
  const p = Math.min(Math.max(1, page), pages);
  const from = (p - 1) * per;
  const items = list.slice(from, from + per);
  const range = total ? `這一頁 ${items.length} 筆（第 ${from + 1}–${from + items.length} 筆，共 ${total} 筆）` : '共 0 筆';
  return { items, page: p, pages, total, start: from + 1, range };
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

/** 經過：回報 → 開始處理 → 完成的待辦 → 修好了，照時間排 */
export interface TimelineEvent {
  at: string;
  text: string;
  tone: 'report' | 'doing' | 'todo' | 'fixed';
}

/** 兩個時間差幾天（照當地日期算，不看幾點） */
export function daysBetween(fromIso: string, toIso: string): number {
  const day = (iso: string) => { const d = new Date(iso); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.max(0, Math.round((day(toIso) - day(fromIso)) / 86_400_000));
}

export function timelineOf(i: Issue, todos: readonly { text: string; done: boolean; doneAt?: string }[]): TimelineEvent[] {
  const ev: TimelineEvent[] = [{ at: i.createdAt, text: '回報了這個問題', tone: 'report' }];
  if (i.startedAt) ev.push({ at: i.startedAt, text: '開始處理', tone: 'doing' });
  for (const t of todos) if (t.done && t.doneAt) ev.push({ at: t.doneAt, text: `完成待辦：${t.text}`, tone: 'todo' });
  if (i.status === 'fixed' && i.fixedAt) {
    const n = daysBetween(i.createdAt, i.fixedAt);
    ev.push({ at: i.fixedAt, text: `完成，標成修好了（${n === 0 ? '回報當天' : `回報後 ${n} 天`}）`, tone: 'fixed' });
  }
  return ev.sort((a, b) => a.at.localeCompare(b.at));
}
