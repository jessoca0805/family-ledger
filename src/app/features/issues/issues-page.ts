import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { UiService } from '../../core/services/ui.service';
import { IssuesStore } from '../../core/stores/issues.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { Issue, ISSUE_KINDS, ISSUE_PAGES, ISSUE_STATUSES, IssueStatus, Todo } from '../../core/models/issue';
import {
  filterIssues, highlight, ISSUE_SORTS, IssueSort, KindFilter, pageOf, paginate, sortIssues, StatusFilter,
} from './issue-list';

type Filter = StatusFilter;

/** 測試回報：左邊問題清單、右邊內容與待辦（手機上點開才看內容） */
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
      <section class="issue-filters" [class.issue-filters--away]="!!openId()" aria-label="篩選">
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

      <div class="issue-sheet" [class.issue-sheet--detail]="!!openId()">
        <section class="issue-list" aria-label="問題清單">
          <div class="issue-list__bar">
            <span class="muted small">{{ paged().range }}</span>
            <div class="issue-list__sort">
              <span class="muted small">排序</span>
              <div class="issue-seg issue-seg--small" role="group" aria-label="排序">
                @for (o of sorts; track o.id) {
                  <button type="button" [class.on]="sort() === o.id" [attr.aria-pressed]="sort() === o.id"
                    (click)="setSort(o.id)">{{ o.label }}</button>
                }
              </div>
            </div>
          </div>

          @for (i of paged().items; track i.id) {
            <button type="button" class="issue-item" [class.on]="current()?.id === i.id" [class.issue-item--fixed]="i.status === 'fixed'"
              [class.tx-flash]="flashId() === i.id" [attr.data-issue-id]="i.id" (click)="select(i.id)">
              <span class="issue-item__title">
                <span class="issue-tag issue-tag--{{ i.kind }}">{{ kindLabel(i) }}</span>
                <span class="issue-item__text">@for (p of parts(i.title); track $index) {<span [class.issue-hit]="p.hit">{{ p.text }}</span>}</span>
              </span>
              <span class="issue-item__meta">
                <span class="issue-item__status issue-item__status--{{ i.status }}">{{ statusLabel(i) }}</span>
                {{ metaLine(i) }}
              </span>
            </button>
          } @empty {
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

        <section class="issue-detail" aria-label="問題內容">
          @if (current(); as i) {
            <button type="button" class="link issue-detail__back" (click)="openId.set(null)">‹ 回到清單</button>
            <div class="issue-detail__head">
              <div class="issue-detail__titles">
                <h2>{{ i.title }}</h2>
                <p class="muted small">{{ pageText(i) }}　·　{{ when(i.createdAt, true) }} {{ who(i) }}記的</p>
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
              @if (i.status === 'fixed') {
                <button type="button" class="btn btn--ghost btn--small" (click)="setStatus(i, 'open')">又出現了</button>
              }
            </div>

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
                @if (currentTodos().length) {
                  <span class="muted small">{{ doneCount(currentTodos()) }} / {{ currentTodos().length }} 完成</span>
                }
              </div>
              @for (t of currentTodos(); track t.id) {
                <div class="todo-row">
                  <label class="todo-row__check">
                    <input type="checkbox" [checked]="t.done" (change)="toggle(t, $any($event.target).checked)" />
                    <span [class.todo-row__done]="t.done">{{ t.text }}</span>
                  </label>
                  @if (t.done && t.doneAt) { <span class="muted small">{{ when(t.doneAt) }} 完成</span> }
                  <button type="button" class="todo-row__del" (click)="store.removeTodo(t.id)" [attr.aria-label]="'刪除待辦 ' + t.text">✕</button>
                </div>
              }
              <input type="text" class="todo-add" maxlength="80" placeholder="＋ 加待辦，按 Enter 新增"
                aria-label="加一個待辦" (keydown.enter)="addTodo($event, i.id)" />
            </div>
          } @else {
            <div class="empty issue-detail__empty">
              <p>點左邊的問題，看內容和要做的事</p>
            </div>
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
              @if (t.doneAt) { <span class="muted small">{{ when(t.doneAt) }}</span> }
              <button type="button" class="todo-row__del" (click)="store.removeTodo(t.id)" [attr.aria-label]="'刪除待辦 ' + t.text">✕</button>
            </div>
          }
          @if (doneTodos().length > doneShown().length) {
            <button type="button" class="link" (click)="showAllDone.set(true)">看更早做好的（{{ doneTodos().length - doneShown().length }}）›</button>
          }
        }
      </section>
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
  private readonly settings = inject(SettingsStore).settings;

  protected readonly statuses = ISSUE_STATUSES;
  protected readonly tab = signal<'issues' | 'todos'>('issues');
  protected readonly filter = signal<Filter>('open');
  protected readonly sorts = ISSUE_SORTS;
  protected readonly q = signal('');
  protected readonly kind = signal<KindFilter>('all');
  protected readonly sort = signal<IssueSort>('new');
  /** 清單第幾頁（從 1 開始） */
  protected readonly pageNo = signal(1);
  /** 使用者點開的問題（手機上有值才顯示內容） */
  protected readonly openId = signal<string | null>(null);
  protected readonly flashId = signal('');
  protected readonly askFixed = signal<{ issue: Issue; count: number } | null>(null);
  protected readonly viewing = signal<string | null>(null);
  protected readonly showAllDone = signal(false);
  private flashTimer?: ReturnType<typeof setTimeout>;

  private readonly wide = signal(matchMedia('(min-width: 760px)').matches);

  protected readonly unresolved = computed(() => this.store.issues().filter((i) => i.status !== 'fixed').length);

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
  protected readonly shown = computed(() =>
    sortIssues(filterIssues(this.searched(), { q: '', kind: 'all', status: this.filter() }), this.sort()),
  );
  protected readonly paged = computed(() => paginate(this.shown(), this.pageNo()));
  protected readonly pageNumbers = computed(() => Array.from({ length: this.paged().pages }, (_, n) => n + 1));
  /** 右邊顯示的問題：點開的那筆；寬螢幕沒點時顯示這一頁第一筆 */
  protected readonly current = computed(() => {
    const id = this.openId();
    const picked = id ? this.store.issue(id) : undefined;
    if (picked) return picked;
    return this.wide() ? (this.paged().items[0] ?? null) : null;
  });
  protected readonly currentTodos = computed(() => {
    const i = this.current();
    return i ? this.store.todosOf(i.id) : [];
  });
  protected readonly openTodos = computed(() => this.store.todos().filter((t) => !t.done));
  protected readonly doneTodos = computed(() =>
    this.store.todos().filter((t) => t.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')),
  );
  protected readonly doneShown = computed(() => (this.showAllDone() ? this.doneTodos() : this.doneTodos().slice(0, 8)));

  constructor() {
    const mq = matchMedia('(min-width: 760px)');
    mq.addEventListener('change', (e) => this.wide.set(e.matches));

    // 剛記好的問題、或從提示按「去看看」：切到它的分類、選起來、閃一下
    effect(() => {
      const id = this.ui.issueFocus();
      if (!id) return;
      untracked(() => {
        this.ui.issueFocus.set(null);
        if (this.store.issue(id)) this.openIssue(id);
      });
    });
  }

  protected openIssue(id: string): void {
    const issue = this.store.issue(id);
    if (!issue) return;
    this.tab.set('issues');
    this.filter.set(issue.status);
    // 被搜尋字或類型擋住的話，先放開，才看得到它
    if (!filterIssues([issue], { q: this.q(), kind: this.kind(), status: 'all' }).length) {
      this.q.set('');
      this.kind.set('all');
    }
    this.openId.set(id);
    this.reveal(id);
    this.flashId.set(id);
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flashId.set(''), 1800);
    setTimeout(() => document.querySelector(`[data-issue-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
  }

  protected select(id: string): void {
    this.openId.set(id);
    if (!this.wide()) window.scrollTo({ top: 0 });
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

  /** 換排序：篩選不動，回到第 1 頁 */
  protected setSort(s: IssueSort): void {
    this.sort.set(s);
    this.restart();
  }

  protected resetFilters(): void {
    this.q.set('');
    this.kind.set('all');
    this.filter.set('all');
    this.restart();
  }

  protected goPage(n: number): void {
    this.pageNo.set(n);
    if (this.wide()) this.openId.set(null);
    document.querySelector('.issue-list')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** 篩選、搜尋、排序變了：回到第 1 頁，寬螢幕改顯示第一筆 */
  private restart(): void {
    this.pageNo.set(1);
    if (this.wide()) this.openId.set(null);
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

  protected doneCount(list: Todo[]): number {
    return list.filter((t) => t.done).length;
  }

  protected sourceOf(t: Todo): Issue | undefined {
    return t.issueId ? this.store.issue(t.issueId) : undefined;
  }

  protected kindLabel(i: Issue): string {
    const k = ISSUE_KINDS.find((x) => x.id === i.kind);
    return k ? `${k.icon} ${k.label}` : '';
  }

  protected pageIcon(i: Issue): string {
    return ISSUE_PAGES.find((p) => p.id === i.page)?.icon ?? '🐞';
  }

  protected pageText(i: Issue): string {
    const p = ISSUE_PAGES.find((x) => x.id === i.page);
    return p ? `${p.icon} ${p.label}` : '🐞 沒指定頁面';
  }

  protected who(i: Issue): string {
    return i.by === 'dad' ? this.settings().dadName : i.by === 'mom' ? this.settings().momName : '';
  }

  protected metaLine(i: Issue): string {
    const todos = this.store.todosOf(i.id);
    const parts = [
      this.pageText(i),
      `${i.status === 'fixed' && i.fixedAt ? this.when(i.fixedAt) + ' 修好' : this.when(i.createdAt)} ${this.who(i)}`.trim(),
    ];
    if (todos.length) parts.push(`待辦 ${this.doneCount(todos)}/${todos.length}`);
    return parts.join(' · ');
  }

  /** 今天的顯示「今天 21:40」，其他顯示「12/18」 */
  protected when(iso: string, withTime = false): string {
    const d = new Date(iso);
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const sameDay = d.toDateString() === new Date().toDateString();
    const date = sameDay ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`;
    return withTime || sameDay ? `${date} ${time}` : date;
  }
}
