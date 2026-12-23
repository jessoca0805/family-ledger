import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Modal } from '../../shared/components/modal';
import { IssueEditorState, UiService } from '../../core/services/ui.service';
import { IssuesStore } from '../../core/stores/issues.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { ISSUE_KINDS, ISSUE_PAGES, IssueKind, IssuePage, MAX_SHOTS, Reporter } from '../../core/models/issue';
import { toScreenshot } from '../../core/utils/image';

const DEFAULT_EXAMPLE = '例如：日曆超出對話框';

/** 記一個問題／編輯問題：只有標題必填；截圖可選檔或直接貼上 */
@Component({
  selector: 'app-issue-form',
  imports: [Modal],
  host: { '(document:paste)': 'onPaste($event)' },
  template: `
    <app-modal [title]="editing() ? '編輯問題' : '🐞 記一個問題'" (closed)="tryClose()">
      @switch (view()) {
        @case ('discard') {
          <div class="issue-confirm">
            <p>還沒記下來，確定要丟掉嗎？</p>
            <div class="form-actions issue-confirm__actions">
              <button type="button" class="btn btn--ghost" (click)="view.set('form')">繼續寫</button>
              <button type="button" class="btn btn--danger" (click)="closed.emit()">丟掉</button>
            </div>
          </div>
        }
        @case ('delete') {
          <div class="issue-confirm">
            <p>要刪除「{{ title().trim() || state().issue?.title }}」嗎？</p>
            @if (todoCount()) {
              <p class="muted small">它有 {{ todoCount() }} 個待辦，可以一起刪掉，或留在待辦清單裡。</p>
            }
            <div class="form-actions issue-confirm__actions">
              <button type="button" class="btn btn--ghost" (click)="view.set('form')">取消</button>
              @if (todoCount()) {
                <button type="button" class="btn btn--ghost" (click)="remove(false)">只刪問題</button>
                <button type="button" class="btn btn--danger" (click)="remove(true)">連待辦一起刪</button>
              } @else {
                <button type="button" class="btn btn--danger" (click)="remove(true)">刪除</button>
              }
            </div>
          </div>
        }
        @default {
          <div class="form">
            <label class="field">
              <span>一句話說是什麼問題 *</span>
              <input type="text" maxlength="60" [value]="title()" [class.input--error]="showError() && !title().trim()"
                (input)="title.set($any($event.target).value)" (keydown.enter)="save()" [placeholder]="example()" />
              @if (showError() && !title().trim()) {
                <span class="form-error" role="alert">先寫一句話，才知道是什麼問題喔</span>
              }
            </label>

            <fieldset class="field">
              <legend>是哪一種</legend>
              <div class="issue-kinds" role="radiogroup" aria-label="問題類型">
                @for (k of kinds; track k.id) {
                  <button type="button" role="radio" class="issue-kind issue-kind--{{ k.id }}" [class.on]="kind() === k.id"
                    [attr.aria-checked]="kind() === k.id" (click)="kind.set(kind() === k.id ? '' : k.id)">
                    <span class="issue-kind__icon" aria-hidden="true">{{ k.icon }}</span>
                    <span class="issue-kind__text">
                      <b>{{ k.label }}</b>
                      <span class="issue-kind__hint">{{ k.hint }}</span>
                    </span>
                  </button>
                }
              </div>
            </fieldset>

            <fieldset class="field">
              <legend>在哪一頁 @if (!editing() && state().page) { <small class="muted">（已自動選好）</small> }</legend>
              <div class="chip-row" role="radiogroup" aria-label="在哪一頁">
                @for (p of pages; track p.id) {
                  <button type="button" role="radio" class="chip chip--small" [class.on]="page() === p.id"
                    [attr.aria-checked]="page() === p.id" (click)="page.set(page() === p.id ? '' : p.id)">{{ p.icon }} {{ p.label }}</button>
                }
              </div>
            </fieldset>

            <fieldset class="field">
              <legend>誰記的</legend>
              <div class="chip-row" role="radiogroup" aria-label="誰記的">
                @for (r of reporters(); track r.id) {
                  <button type="button" role="radio" class="chip chip--small" [class.on]="by() === r.id"
                    [attr.aria-checked]="by() === r.id" (click)="by.set(r.id)">{{ r.label }}</button>
                }
              </div>
            </fieldset>

            <label class="field">
              <span>發生什麼事、怎麼做會出現（可不填）</span>
              <textarea class="textarea" rows="3" maxlength="1000" [value]="detail()" (input)="detail.set($any($event.target).value)"
                placeholder="例如：托育 → 新增托嬰帳單 → 點繳費日期，月底被切掉"></textarea>
            </label>

            <div class="field">
              <span>截圖（可不加，最多 {{ maxShots }} 張）</span>
              <div class="issue-shots">
                @for (s of shots(); track $index) {
                  <span class="issue-shot">
                    <img [src]="s" alt="截圖 {{ $index + 1 }}" />
                    <button type="button" class="issue-shot__del" (click)="removeShot($index)" [attr.aria-label]="'移除截圖 ' + ($index + 1)">✕</button>
                  </span>
                }
                @if (shots().length < maxShots) {
                  <label class="btn btn--ghost btn--small issue-shots__add">
                    📷 {{ shots().length ? '再加一張' : '加截圖' }}
                    <input type="file" accept="image/*" multiple class="visually-hidden" (change)="pickShots($event)" />
                  </label>
                  <span class="hint issue-shots__paste">也可以直接貼上（⌘V／Ctrl+V）</span>
                }
              </div>
            </div>

            @if (!editing()) {
              <label class="issue-check">
                <input type="checkbox" [checked]="withTodo()" (change)="withTodo.set($any($event.target).checked)" />
                同時加一個待辦「修好：{{ title().trim() || '這個問題' }}」
              </label>
            }

            @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }

            <div class="form-actions">
              @if (editing()) {
                <button type="button" class="btn btn--ghost btn--small danger" (click)="view.set('delete')">🗑️ 刪除這個問題</button>
              }
              <span class="spacer"></span>
              <button type="button" class="btn btn--primary" [class.btn--off]="!title().trim()"
                [attr.aria-disabled]="!title().trim()" (click)="save()">{{ editing() ? '儲存' : '記下來' }}</button>
            </div>
          </div>
        }
      }
    </app-modal>
  `,
})
export class IssueForm implements OnInit {
  readonly state = input.required<IssueEditorState>();
  readonly closed = output<void>();

  private readonly store = inject(IssuesStore);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);
  private readonly settings = inject(SettingsStore).settings;

  protected readonly kinds = ISSUE_KINDS;
  protected readonly pages = ISSUE_PAGES;
  protected readonly maxShots = MAX_SHOTS;

  protected readonly view = signal<'form' | 'discard' | 'delete'>('form');
  protected readonly title = signal('');
  protected readonly kind = signal<IssueKind | ''>('');
  protected readonly page = signal<IssuePage | ''>('');
  protected readonly by = signal<Reporter | ''>('');
  protected readonly detail = signal('');
  protected readonly shots = signal<string[]>([]);
  protected readonly withTodo = signal(true);
  protected readonly showError = signal(false);
  protected readonly error = signal('');

  protected readonly editing = computed(() => !!this.state().issue);
  /** 標題框的例子跟著選的類型換 */
  protected readonly example = computed(() => ISSUE_KINDS.find((k) => k.id === this.kind())?.example ?? DEFAULT_EXAMPLE);
  protected readonly todoCount = computed(() => {
    const id = this.state().issue?.id;
    return id ? this.store.todosOf(id).length : 0;
  });
  protected readonly reporters = computed(() => [
    { id: 'mom' as const, label: this.settings().momName },
    { id: 'dad' as const, label: this.settings().dadName },
  ]);

  private initial = '';

  ngOnInit(): void {
    const { issue, page } = this.state();
    if (issue) {
      this.title.set(issue.title);
      this.kind.set(issue.kind);
      this.page.set(issue.page);
      this.by.set(issue.by ?? '');
      this.detail.set(issue.detail);
      this.shots.set([...issue.shots]);
    } else {
      this.page.set(page ?? '');
      this.by.set(this.ui.reporter());
    }
    this.initial = this.fingerprint();
  }

  /** 按 ✕、點背景、Esc：有填東西就先問一下 */
  protected tryClose(): void {
    if (this.view() !== 'form') return this.view.set('form');
    if (this.fingerprint() !== this.initial) this.view.set('discard');
    else this.closed.emit();
  }

  protected save(): void {
    const title = this.title().trim();
    if (!title) {
      this.showError.set(true);
      return;
    }
    const draft = {
      title,
      kind: this.kind() || 'ux',
      page: this.page(),
      detail: this.detail(),
      shots: this.shots(),
      ...(this.by() ? { by: this.by() as Reporter } : {}),
    };
    if (this.by()) this.ui.reporter.set(this.by() as Reporter);

    const existing = this.state().issue;
    if (existing) {
      try {
        this.store.updateIssue(existing.id, draft);
      } catch {
        this.error.set('存不下了 😢 截圖可能太大，刪掉一張再試試');
        return;
      }
      this.closed.emit();
      this.ui.notify('已更新 ✏️');
      return;
    }

    let added;
    try {
      added = this.store.addIssue(draft, this.withTodo());
    } catch {
      this.error.set('存不下了 😢 截圖可能太大，刪掉一張再試試');
      return;
    }
    const { issue, todo } = added;
    const onIssuesPage = this.router.url.startsWith('/issues');
    this.closed.emit();
    // 在回報頁記的：翻到那一列閃一下就好，不再跳出內容視窗
    if (onIssuesPage) this.ui.issueFocus.set({ id: issue.id, open: false });
    this.ui.notify(`✅ 記好了${todo ? '，也加了 1 個待辦' : ''}`, [
      ...(onIssuesPage
        ? []
        : [{ label: '去看看', run: () => { this.ui.issueFocus.set({ id: issue.id, open: true }); this.router.navigateByUrl('/issues'); } }]),
      { label: '復原', run: () => { this.store.removeIssue(issue.id, true); this.ui.notify('已復原，沒有記下來'); } },
    ]);
  }

  protected remove(withTodos: boolean): void {
    const issue = this.state().issue;
    if (!issue) return;
    this.store.removeIssue(issue.id, withTodos);
    this.closed.emit();
    this.ui.notify('已刪除這個問題');
  }

  protected async pickShots(e: Event): Promise<void> {
    const el = e.target as HTMLInputElement;
    await this.addShots([...(el.files ?? [])]);
    el.value = '';
  }

  protected onPaste(e: ClipboardEvent): void {
    if (this.view() !== 'form') return;
    const files = [...(e.clipboardData?.items ?? [])]
      .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
      .map((i) => i.getAsFile())
      .filter((f): f is File => !!f);
    if (!files.length) return;
    e.preventDefault();
    void this.addShots(files);
  }

  protected removeShot(i: number): void {
    this.shots.update((list) => list.filter((_, j) => j !== i));
  }

  private async addShots(files: File[]): Promise<void> {
    this.error.set('');
    for (const file of files) {
      if (this.shots().length >= MAX_SHOTS) {
        this.ui.notify(`截圖最多 ${MAX_SHOTS} 張`);
        break;
      }
      try {
        const shot = await toScreenshot(file);
        this.shots.update((list) => [...list, shot]);
      } catch {
        this.ui.notify('這張圖讀不進來，換一張試試 📷');
      }
    }
  }

  private fingerprint(): string {
    return JSON.stringify([this.title().trim(), this.kind(), this.page(), this.by(), this.detail().trim(), this.shots().length]);
  }
}
