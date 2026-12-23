import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { UiService } from '../../core/services/ui.service';
import { IssuesStore } from '../../core/stores/issues.store';
import { Issue, ISSUE_KINDS, ISSUE_PAGES, ISSUE_STATUSES, IssueStatus, Todo } from '../../core/models/issue';
import {
  filterIssues, highlight, IssueSort, KindFilter, pageOf, paginate, sortIssues, SortDir, StatusFilter, timelineOf,
} from './issue-list';

type Filter = StatusFilter;

interface Column {
  id: 'no' | 'kind' | 'title' | 'page' | 'status' | 'created' | 'fixed' | 'todo' | 'del';
  label: string;
  /** 可以點標題排序 */
  sort?: IssueSort;
  /** 標題和內容置中（其他靠左） */
  center?: boolean;
}

/** 清單的欄位，順序就是表格由左到右 */
const COLUMNS: Column[] = [
  { id: 'no', label: 'No.', center: true },
  { id: 'kind', label: '類型', sort: 'kind' },
  { id: 'title', label: '問題' },
  { id: 'page', label: '頁面', sort: 'page' },
  { id: 'status', label: '狀態', sort: 'status' },
  { id: 'created', label: '回報日', sort: 'created', center: true },
  { id: 'fixed', label: '完成日', sort: 'fixed', center: true },
  { id: 'todo', label: '待辦', sort: 'todo' },
  { id: 'del', label: '刪除', center: true },
];

/** 測試回報：問題清單（表格，可按欄位排序）；點一列跳出視窗看內容、待辦和經過 */
@Component({
  selector: 'app-issues-page',
  imports: [Modal],
  template: `
    <div class="issues-head">
      <h1>測試回報</h1>
      <div class="issues-seg" role="tablist" aria-label="問題或待辦">
        <button type="button" role="tab" [class.on]="tab() === 'issues'" [attr.aria-selected]="tab() === 'issues'"
          (click)="tab.set('issues')">問題 <span class="issues-seg__n issues-seg__n--issue">{{ unresolved() }}</span></button>
        <button type="button" role="tab" [class.on]="tab() === 'todos'" [attr.aria-selected]="tab() === 'todos'"
          (click)="tab.set('todos')">待辦 <span class="issues-seg__n issues-seg__n--todo">{{ openTodos().length }}</span></button>
      </div>
      <span class="spacer"></span>
      <button type="button" class="btn btn--primary issues-head__add" (click)="ui.openIssueEditor()">＋ 記一個問題</button>
    </div>

    @if (tab() === 'issues') {
      <section class="issue-filters" aria-label="篩選">
        <label class="issue-search">
          <span aria-hidden="true">🔍</span>
          <span class="visually-hidden">搜尋問題</span>
          <input type="search" [value]="q()" (input)="setQuery($any($event.target).value)"
            placeholder="搜尋標題或內容，例如「鍵盤」「補助」" />
          @if (q()) {
            <button type="button" class="issue-search__clear" (click)="setQuery('')" aria-label="清除搜尋">✕</button>
          }
        </label>

        <div class="issue-filter-row">
          <span class="issue-filter-row__label">類型</span>
          <div class="chip-row" role="group" aria-label="類型篩選">
            @for (k of kindFilters(); track k.id) {
              <button type="button" class="chip chip--small issue-kind-chip" [class.on]="kind() === k.id"
                [attr.aria-pressed]="kind() === k.id" (click)="setKind(k.id)">
                <span aria-hidden="true">{{ k.icon }}</span> {{ k.label }} <b>{{ k.count }}</b>
              </button>
            }
          </div>
        </div>

        <div class="issue-filter-row">
          <span class="issue-filter-row__label">狀態</span>
          <div class="issue-seg" role="group" aria-label="狀態篩選">
            @for (f of filters(); track f.id) {
              <button type="button" [class.on]="filter() === f.id" [attr.aria-pressed]="filter() === f.id"
                (click)="setFilter(f.id)">{{ f.label }} {{ f.count }}</button>
            }
          </div>
        </div>
      </section>

      <div class="issue-sheet">
        <section class="issue-list" aria-label="問題清單">
          <p class="muted small issue-list__range">{{ paged().range }}</p>

          @if (paged().items.length) {
            <div class="issue-table-wrap">
              <table class="issue-table">
                <thead>
                  <tr>
                    @for (c of columns; track c.id) {
                      <th scope="col" class="issue-table__{{ c.id }}" [class.issue-table--center]="c.center"
                        [attr.aria-sort]="c.sort ? ariaSort(c.sort) : null">
                        @if (c.sort; as s) {
                          <button type="button" class="issue-sort" [class.issue-sort--left]="!c.center" [class.on]="sort() === s"
                            [attr.aria-pressed]="sort() === s" [attr.title]="'依' + c.label + '排序，再點一次切換正排／倒排'"
                            (click)="toggleSort(s)">@if (c.center) {<span class="issue-sort__arrow" aria-hidden="true"></span>}{{ c.label }}<span class="issue-sort__arrow" aria-hidden="true">{{ arrow(s) }}</span></button>
                        } @else if (c.id === 'del') {
                          <span class="visually-hidden">{{ c.label }}</span>
                        } @else {
                          {{ c.label }}
                        }
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (i of paged().items; track i.id; let n = $index) {
                    @let t = stat(i.id);
                    <tr [class.on]="current()?.id === i.id" [class.tx-flash]="flashId() === i.id" [attr.data-issue-id]="i.id" (click)="select(i.id)">
                      <td class="issue-table--center issue-table__num">{{ paged().start + n }}</td>
                      <td><span class="issue-tag issue-tag--{{ i.kind }}">{{ kindName(i) }}</span></td>
                      <td>
                        <button type="button" class="issue-row__title" [attr.title]="i.title"
                          [attr.aria-current]="current()?.id === i.id ? 'true' : null" (click)="$event.stopPropagation(); select(i.id)">@for (p of parts(i.title); track $index) {<span [class.issue-hit]="p.hit">{{ p.text }}</span>}</button>
                      </td>
                      <td>{{ pageName(i) }}</td>
                      <td><span class="issue-pill issue-pill--{{ i.status }}">{{ statusLabel(i) }}</span></td>
                      <td class="issue-table--center">{{ md(i.createdAt) }}</td>
                      <td class="issue-table--center">{{ i.status === 'fixed' && i.fixedAt ? md(i.fixedAt) : '—' }}</td>
                      <td>
                        @if (t.total) {
                          <span class="issue-progress">
                            <span class="issue-progress__bar"><span class="issue-progress__fill" [class.issue-progress__fill--done]="t.done === t.total"
                              [style.width.%]="(t.done / t.total) * 100"></span></span>
                            <span>{{ t.done }}/{{ t.total }}</span>
                          </span>
                          <span class="issue-progress__text" [class.issue-progress__text--done]="t.done === t.total">{{ t.done === t.total ? '全部完成' : '還有 ' + (t.total - t.done) + ' 件' }}</span>
                        } @else {
                          <span class="issue-progress__text">沒有待辦</span>
                        }
                      </td>
                      <td class="issue-table--center">
                        <button type="button" class="issue-del" title="刪除這個問題" [attr.aria-label]="'刪除問題：' + i.title" (click)="$event.stopPropagation(); deleting.set(i)">
                          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"></path></svg>
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty">
              @if (!store.issues().length) {
                <p>還沒有記錄任何問題</p>
                <p class="small">測試時看到怪怪的地方，按右上角 🐞 就能記下來</p>
              } @else if (q().trim() || kind() !== 'all') {
                <p>找不到符合的問題</p>
                <button type="button" class="btn btn--ghost btn--small" (click)="resetFilters()">清除所有篩選</button>
              } @else {
                <p>這裡沒有問題 🎉</p>
              }
            </div>
          }

          @if (paged().pages > 1) {
            <nav class="issue-pager" aria-label="分頁">
              <button type="button" [disabled]="paged().page === 1" (click)="goPage(paged().page - 1)" aria-label="上一頁">‹</button>
              @for (n of pageNumbers(); track n) {
                <button type="button" [class.on]="paged().page === n" [attr.aria-current]="paged().page === n ? 'page' : null"
                  [attr.aria-label]="'第 ' + n + ' 頁'" (click)="goPage(n)">{{ n }}</button>
              }
              <button type="button" [disabled]="paged().page === paged().pages" (click)="goPage(paged().page + 1)" aria-label="下一頁">›</button>
            </nav>
          }
        </section>

      </div>
    } @else {
      <section class="card issue-todo-card" aria-label="待辦">
        <input type="text" class="todo-add" maxlength="80" placeholder="＋ 加一個待辦，按 Enter 新增"
          aria-label="加一個待辦" (keydown.enter)="addTodo($event)" />
        @for (t of openTodos(); track t.id) {
          <div class="todo-row">
            <label class="todo-row__check">
              <input type="checkbox" [checked]="t.done" (change)="toggle(t, $any($event.target).checked)" />
              <span>{{ t.text }}</span>
            </label>
            @if (sourceOf(t); as src) {
              <button type="button" class="chip chip--small todo-row__src" (click)="openIssue(src.id)">{{ pageIcon(src) }} {{ src.title }}</button>
            }
            <button type="button" class="todo-row__del" (click)="store.removeTodo(t.id)" [attr.aria-label]="'刪除待辦 ' + t.text">✕</button>
          </div>
        } @empty {
          <p class="muted small issue-todo-card__empty">沒有要做的事 🎉</p>
        }

        @if (doneTodos().length) {
          <h3 class="issue-todo-card__done">✅ 做好了 <small class="muted">{{ doneTodos().length }}</small></h3>
          @for (t of doneShown(); track t.id) {
            <div class="todo-row">
              <label class="todo-row__check">
                <input type="checkbox" [checked]="t.done" (change)="toggle(t, $any($event.target).checked)" />
                <span class="todo-row__done">{{ t.text }}</span>
              </label>
              @if (t.doneAt) { <span class="muted small">{{ md(t.doneAt) }}</span> }
              <button type="button" class="todo-row__del" (click)="store.removeTodo(t.id)" [attr.aria-label]="'刪除待辦 ' + t.text">✕</button>
            </div>
          }
          @if (doneTodos().length > doneShown().length) {
            <button type="button" class="link" (click)="showAllDone.set(true)">看更早做好的（{{ doneTodos().length - doneShown().length }}）›</button>
          }
        }
      </section>
    }

    @if (current(); as i) {
      @let t = stat(i.id);
      <app-modal title="問題內容" [wide]="true" (closed)="closeDetail()">
        <div class="issue-detail">
          <div class="issue-detail__head">
            <div class="issue-detail__titles">
              <span class="issue-tag issue-tag--{{ i.kind }}">{{ kindName(i) }}</span>
              <h3 class="issue-detail__title">{{ i.title }}</h3>
              <p class="muted small">頁面：{{ pageName(i) }}・回報日 {{ md(i.createdAt) }}</p>
            </div>
            <button type="button" class="btn btn--ghost btn--small" (click)="ui.openIssueEditor({ issue: i })">✏️ 編輯</button>
          </div>

          <div class="issue-status">
            <span class="muted small">狀態</span>
            <div class="chip-row" role="radiogroup" aria-label="狀態">
              @for (s of statuses; track s.id) {
                <button type="button" role="radio" class="chip chip--small" [class.on]="i.status === s.id"
                  [attr.aria-checked]="i.status === s.id" (click)="setStatus(i, s.id)">{{ s.label }}</button>
              }
            </div>
          </div>
          @if (i.status === 'fixed' && t.total > t.done) {
            <p class="issue-warn" role="status">標成修好了，但還有 {{ t.total - t.done }} 件待辦沒做完。</p>
          }

          @if (i.detail) {
            <div class="issue-box">
              <span class="issue-box__label">發生什麼事</span>
              <p>{{ i.detail }}</p>
            </div>
          }

          @if (i.shots.length) {
            <div class="issue-shots">
              @for (s of i.shots; track $index) {
                <button type="button" class="issue-shot" (click)="viewing.set(s)" [attr.aria-label]="'放大截圖 ' + ($index + 1)">
                  <img [src]="s" alt="" />
                </button>
              }
            </div>
          }

          <div class="issue-todos">
            <div class="issue-todos__head">
              <h3>要做的事</h3>
              @if (t.total) {
                <span class="issue-progress__bar issue-progress__bar--wide"><span class="issue-progress__fill"
                  [class.issue-progress__fill--done]="t.done === t.total" [style.width.%]="(t.done / t.total) * 100"></span></span>
                <span class="issue-progress__text" [class.issue-progress__text--done]="t.done === t.total">{{ t.done }}/{{ t.total }}・{{ t.done === t.total ? '全部完成' : '還有 ' + (t.total - t.done) + ' 件' }}</span>
              }
            </div>
            @for (td of currentTodos(); track td.id) {
              <div class="todo-row todo-row--issue" [class.todo-row--done]="td.done">
                <label class="todo-row__check">
                  <input type="checkbox" [checked]="td.done" (change)="toggle(td, $any($event.target).checked)" />
                  <span>{{ td.text }}</span>
                </label>
                <span class="todo-row__when" [class.todo-row__when--done]="td.done">{{ td.done && td.doneAt ? md(td.doneAt) + ' 完成' : '還沒做' }}</span>
                <button type="button" class="todo-row__del" (click)="store.removeTodo(td.id)" [attr.aria-label]="'刪除待辦 ' + td.text" title="拿掉這個待辦">✕</button>
              </div>
            } @empty {
              <p class="muted small">還沒有待辦。</p>
            }
            <input type="text" class="todo-add" maxlength="80" placeholder="＋ 加待辦，按 Enter 新增"
              aria-label="加一個待辦" (keydown.enter)="addTodo($event, i.id)" />
          </div>

          <div class="issue-timeline">
            <h3>經過</h3>
            <ol>
              @for (e of timeline(); track $index) {
                <li class="issue-timeline__item issue-timeline__item--{{ e.tone }}">
                  <span class="issue-timeline__when">{{ md(e.at) }} {{ hm(e.at) }}</span>
                  <span class="issue-timeline__dot" aria-hidden="true"></span>
                  <span>{{ e.text }}</span>
                </li>
              }
            </ol>
          </div>
        </div>
      </app-modal>
    }

    @if (deleting(); as d) {
      <app-modal title="刪除這個問題？" (closed)="deleting.set(null)">
        <div class="issue-confirm issue-confirm--delete">
          <p>「{{ d.title }}」{{ stat(d.id).total ? '和它的 ' + stat(d.id).total + ' 件待辦會一起刪掉' : '會被刪掉' }}，刪了就找不回來。</p>
          <div class="form-actions">
            <button type="button" class="btn btn--ghost" (click)="deleting.set(null)">先不要</button>
            <button type="button" class="btn btn--danger" (click)="remove(d)">刪除</button>
          </div>
        </div>
      </app-modal>
    }

    @if (askFixed(); as ask) {
      <app-modal title="待辦都完成了 🎉" (closed)="askFixed.set(null)">
        <div class="issue-confirm">
          <p>{{ ask.count }} 個待辦都完成了！</p>
          <p class="muted small">要把「{{ ask.issue.title }}」標成修好了嗎？</p>
          <div class="form-actions issue-confirm__actions">
            <button type="button" class="btn btn--ghost" (click)="askFixed.set(null)">先不要</button>
            <button type="button" class="btn btn--primary" (click)="markFixed(ask.issue)">標成修好了</button>
          </div>
        </div>
      </app-modal>
    }

    @if (viewing(); as src) {
      <app-modal title="截圖" (closed)="viewing.set(null)">
        <img class="issue-shot-full" [src]="src" alt="截圖" />
      </app-modal>
    }
  `,
})
export class IssuesPage {
  protected readonly ui = inject(UiService);
  protected readonly store = inject(IssuesStore);

  protected readonly statuses = ISSUE_STATUSES;
  protected readonly columns = COLUMNS;
  protected readonly tab = signal<'issues' | 'todos'>('issues');
  protected readonly filter = signal<Filter>('all');
  protected readonly q = signal('');
  protected readonly kind = signal<KindFilter>('all');
  /** 一進來照回報日舊到新 */
  protected readonly sort = signal<IssueSort>('created');
  protected readonly dir = signal<SortDir>('asc');
  /** 清單第幾頁（從 1 開始） */
  protected readonly pageNo = signal(1);
  /** 點開的問題（有值就跳出內容視窗） */
  protected readonly openId = signal<string | null>(null);
  protected readonly flashId = signal('');
  protected readonly askFixed = signal<{ issue: Issue; count: number } | null>(null);
  protected readonly deleting = signal<Issue | null>(null);
  protected readonly viewing = signal<string | null>(null);
  protected readonly showAllDone = signal(false);
  private flashTimer?: ReturnType<typeof setTimeout>;

  protected readonly unresolved = computed(() => this.store.issues().filter((i) => i.status !== 'fixed').length);

  /** 每個問題的待辦：做完幾件、總共幾件 */
  private readonly stats = computed(() => {
    const map = new Map<string, { done: number; total: number }>();
    for (const t of this.store.todos()) {
      if (!t.issueId) continue;
      const s = map.get(t.issueId) ?? { done: 0, total: 0 };
      s.total++;
      if (t.done) s.done++;
      map.set(t.issueId, s);
    }
    return map;
  });

  /** 搜尋字和類型篩過的（還沒套狀態） */
  private readonly searched = computed(() => filterIssues(this.store.issues(), { q: this.q(), kind: this.kind(), status: 'all' }));
  /** 狀態的數字跟著搜尋字和類型走 */
  protected readonly filters = computed(() => {
    const list = this.searched();
    return [
      { id: 'all' as Filter, label: '全部', count: list.length },
      ...ISSUE_STATUSES.map((s) => ({ id: s.id as Filter, label: s.label, count: list.filter((i) => i.status === s.id).length })),
    ];
  });
  /** 類型的數字跟著搜尋字和狀態走 */
  protected readonly kindFilters = computed(() => {
    const list = filterIssues(this.store.issues(), { q: this.q(), kind: 'all', status: this.filter() });
    return [
      { id: 'all' as KindFilter, icon: '📋', label: '全部', count: list.length },
      ...ISSUE_KINDS.map((k) => ({ id: k.id as KindFilter, icon: k.icon, label: k.label, count: list.filter((i) => i.kind === k.id).length })),
    ];
  });
  /** 篩選＋排序後的完整清單 */
  protected readonly shown = computed(() => {
    const stats = this.stats();
    const left = (i: Issue) => { const s = stats.get(i.id); return s ? s.total - s.done : 0; };
    return sortIssues(filterIssues(this.searched(), { q: '', kind: 'all', status: this.filter() }), this.sort(), this.dir(), left);
  });
  protected readonly paged = computed(() => paginate(this.shown(), this.pageNo()));
  protected readonly pageNumbers = computed(() => Array.from({ length: this.paged().pages }, (_, n) => n + 1));
  /** 視窗裡顯示的問題 */
  protected readonly current = computed(() => {
    const id = this.openId();
    return (id ? this.store.issue(id) : undefined) ?? null;
  });
  protected readonly currentTodos = computed(() => {
    const i = this.current();
    return i ? this.store.todosOf(i.id) : [];
  });
  protected readonly timeline = computed(() => {
    const i = this.current();
    return i ? timelineOf(i, this.currentTodos()) : [];
  });
  protected readonly openTodos = computed(() => this.store.todos().filter((t) => !t.done));
  protected readonly doneTodos = computed(() =>
    this.store.todos().filter((t) => t.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')),
  );
  protected readonly doneShown = computed(() => (this.showAllDone() ? this.doneTodos() : this.doneTodos().slice(0, 8)));

  constructor() {
    // 剛記好的問題：翻到它那一頁、閃一下；從提示按「去看看」還會跳出內容視窗
    effect(() => {
      const focus = this.ui.issueFocus();
      if (!focus) return;
      untracked(() => {
        this.ui.issueFocus.set(null);
        if (this.store.issue(focus.id)) this.openIssue(focus.id, focus.open);
      });
    });
  }

  protected stat(id: string): { done: number; total: number } {
    return this.stats().get(id) ?? { done: 0, total: 0 };
  }

  /** 翻到這個問題那一頁、閃一下；open 時跳出內容視窗 */
  protected openIssue(id: string, open = true): void {
    const issue = this.store.issue(id);
    if (!issue) return;
    this.tab.set('issues');
    // 被篩選擋住的話，先放開，才看得到它
    if (!filterIssues([issue], { q: this.q(), kind: this.kind(), status: this.filter() }).length) {
      this.q.set('');
      this.kind.set('all');
      this.filter.set('all');
    }
    if (open) this.openId.set(id);
    this.reveal(id);
    this.flashId.set(id);
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flashId.set(''), 1800);
    setTimeout(() => document.querySelector(`[data-issue-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
  }

  /** 點一列：跳出內容視窗 */
  protected select(id: string): void {
    this.openId.set(id);
  }

  /** 關內容視窗；上面還疊著截圖、刪除或詢問視窗時，Esc 只關最上面那個 */
  protected closeDetail(): void {
    if (this.viewing() || this.askFixed() || this.deleting() || this.ui.issueEditor()) return;
    this.openId.set(null);
  }

  protected setFilter(f: Filter): void {
    this.filter.set(f);
    this.restart();
  }

  protected setKind(k: KindFilter): void {
    this.kind.set(k);
    this.restart();
  }

  protected setQuery(q: string): void {
    this.q.set(q);
    this.restart();
  }

  /** 點欄位標題：換一欄從正排開始；同一欄再點一次切換正排／倒排 */
  protected toggleSort(s: IssueSort): void {
    if (this.sort() === s) {
      this.dir.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sort.set(s);
      this.dir.set('asc');
    }
    this.restart();
  }

  protected arrow(s: IssueSort): string {
    return this.sort() === s ? (this.dir() === 'asc' ? '↑' : '↓') : '';
  }

  protected ariaSort(s: IssueSort): string {
    return this.sort() === s ? (this.dir() === 'asc' ? 'ascending' : 'descending') : 'none';
  }

  protected resetFilters(): void {
    this.q.set('');
    this.kind.set('all');
    this.filter.set('all');
    this.restart();
  }

  protected goPage(n: number): void {
    this.pageNo.set(n);
    document.querySelector('.issue-list')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** 篩選、搜尋、排序變了：回到第 1 頁 */
  private restart(): void {
    this.pageNo.set(1);
  }

  /** 翻到這一筆所在的那一頁 */
  private reveal(id: string): void {
    this.pageNo.set(pageOf(this.shown(), (i) => i.id === id));
  }

  /** 改狀態後跟著切到那個分類，選起來的問題不會從清單消失 */
  protected setStatus(i: Issue, status: IssueStatus): void {
    this.store.setStatus(i.id, status);
    if (this.filter() !== 'all') this.filter.set(status);
    this.openId.set(i.id);
    this.reveal(i.id);
  }

  /** 刪除問題和它的待辦；清單、頁數、數字會跟著更新 */
  protected remove(i: Issue): void {
    this.deleting.set(null);
    this.store.removeIssue(i.id, true);
    if (this.openId() === i.id) this.openId.set(null);
    this.ui.notify('🗑️ 刪掉了');
  }

  protected parts(text: string) {
    return highlight(text, this.q());
  }

  protected statusLabel(i: Issue): string {
    return ISSUE_STATUSES.find((s) => s.id === i.status)?.label ?? '';
  }

  protected markFixed(i: Issue): void {
    this.askFixed.set(null);
    this.setStatus(i, 'fixed');
    this.ui.notify('✅ 標成修好了');
  }

  protected toggle(t: Todo, done: boolean): void {
    this.store.toggleTodo(t.id, done);
    if (!done || !t.issueId) return;
    const issue = this.store.issue(t.issueId);
    const todos = this.store.todosOf(t.issueId);
    if (issue && issue.status !== 'fixed' && todos.length && todos.every((x) => x.done)) {
      this.askFixed.set({ issue, count: todos.length });
    }
  }

  protected addTodo(e: Event, issueId?: string): void {
    const el = e.target as HTMLInputElement;
    const text = el.value.trim();
    if (!text) return;
    this.store.addTodo(text, issueId);
    // 開始拆待辦 = 開始處理
    const issue = issueId ? this.store.issue(issueId) : undefined;
    if (issue?.status === 'fixed') this.setStatus(issue, 'doing');
    el.value = '';
  }

  protected sourceOf(t: Todo): Issue | undefined {
    return t.issueId ? this.store.issue(t.issueId) : undefined;
  }

  protected kindName(i: Issue): string {
    return ISSUE_KINDS.find((x) => x.id === i.kind)?.label ?? '';
  }

  protected pageIcon(i: Issue): string {
    return ISSUE_PAGES.find((p) => p.id === i.page)?.icon ?? '🐞';
  }

  protected pageName(i: Issue): string {
    return ISSUE_PAGES.find((x) => x.id === i.page)?.label ?? '沒指定';
  }

  /** 「12/05」 */
  protected md(iso: string): string {
    const d = new Date(iso);
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }

  /** 「21:40」 */
  protected hm(iso: string): string {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}
