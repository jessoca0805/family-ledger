import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { LedgerStore } from '../../core/stores/ledger.store';
import { UiService } from '../../core/services/ui.service';
import { Book, BOOK_COLORS, BOOK_ICONS } from '../../core/models/ledger';
import { TwdPipe } from '../../shared/pipes/twd.pipe';

/** 新增／編輯帳本；編輯時可調整順序或刪除（刪除時選擇帳目搬走或一起刪） */
@Component({
  selector: 'app-book-editor',
  imports: [Modal, TwdPipe],
  template: `
    @if (!deleting()) {
      <app-modal [title]="book() ? '編輯帳本' : '新增帳本'" (closed)="closed.emit()">
        <div class="form">
          <label class="field">
            <span>帳本名稱</span>
            <input type="text" maxlength="12" [value]="name()" (input)="name.set($any($event.target).value)"
              (keydown.enter)="save()" placeholder="例如：共同包、寶寶、汽車、旅遊基金" />
          </label>

          <fieldset class="field">
            <legend>圖示</legend>
            <div class="icon-pick" role="radiogroup" aria-label="帳本圖示">
              @for (ic of icons; track ic) {
                <button type="button" class="icon-pick__btn" role="radio" [class.on]="icon() === ic"
                  [attr.aria-checked]="icon() === ic" (click)="icon.set(ic)">{{ ic }}</button>
              }
            </div>
          </fieldset>

          <fieldset class="field">
            <legend>顏色</legend>
            <div class="color-pick" role="radiogroup" aria-label="帳本顏色">
              @for (c of colors; track c; let i = $index) {
                <button type="button" class="color-pick__btn" role="radio" [class.on]="color() === c" [style.background]="c"
                  [attr.aria-checked]="color() === c" [attr.aria-label]="'顏色 ' + (i + 1)" (click)="color.set(c)"></button>
              }
            </div>
          </fieldset>

          <div class="book-preview" [style.background]="color()">
            <span class="book-preview__icon">{{ icon() }}</span>
            <span class="book-preview__name">{{ name().trim() || '帳本名稱' }}<small>{{ count() }} 筆</small></span>
          </div>

          @if (book(); as b) {
            <div class="field">
              <span>順序</span>
              <div class="chip-row">
                <button type="button" class="chip chip--small" [disabled]="index() === 0" (click)="ledger.moveBook(b.id, -1)">◀ 往前</button>
                <button type="button" class="chip chip--small" [disabled]="index() === ledger.books().length - 1" (click)="ledger.moveBook(b.id, 1)">往後 ▶</button>
              </div>
            </div>
          }

          @if (book() && ledger.books().length <= 1) {
            <p class="muted small">這是唯一的一本帳本，至少要保留一本；先新增另一本帳本，就可以刪除它。</p>
          }
          @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
          <div class="form-actions">
            @if (book()) {
              <button type="button" class="btn btn--ghost danger" [disabled]="ledger.books().length <= 1"
                [attr.title]="ledger.books().length <= 1 ? '至少要保留一本帳本' : null" (click)="startDelete()">🗑️ 刪除帳本</button>
            }
            <span class="spacer"></span>
            <button type="button" class="btn btn--ghost" (click)="closed.emit()">取消</button>
            <button type="button" class="btn btn--primary" (click)="save()">{{ book() ? '儲存' : '建立帳本' }}</button>
          </div>
        </div>
      </app-modal>
    } @else {
      <app-modal [title]="'刪除「' + book()!.icon + ' ' + book()!.name + '」？'" (closed)="cancelDelete()">
        <div class="form">
          @if (count()) {
            <p class="delete-book__info">這本帳裡有 <b>{{ count() }} 筆</b>，合計 {{ total() | twd }}。</p>
            <div class="delete-book__opts" role="radiogroup" aria-label="帳目要怎麼處理">
              <button type="button" class="delete-book__opt" role="radio" [class.on]="mode() === 'move'"
                [attr.aria-checked]="mode() === 'move'" (click)="mode.set('move')">
                <span class="delete-book__radio"></span>
                <span>把帳搬到其他帳本<small>帳不會不見，只是換本</small></span>
              </button>
              @if (mode() === 'move') {
                <div class="chip-row delete-book__targets">
                  @for (o of others(); track o.id) {
                    <button type="button" class="chip chip--small" [class.on]="moveTo() === o.id" (click)="moveTo.set(o.id)">{{ o.icon }} {{ o.name }}</button>
                  }
                </div>
              }
              <button type="button" class="delete-book__opt" role="radio" [class.on]="mode() === 'delete'"
                [attr.aria-checked]="mode() === 'delete'" (click)="mode.set('delete')">
                <span class="delete-book__radio"></span>
                <span>連同 {{ count() }} 筆帳一起刪除<small class="danger">刪除後無法復原</small></span>
              </button>
            </div>
          } @else {
            <p class="delete-book__info">這本帳還沒有任何帳目，刪除後就不會再出現。</p>
          }
          <div class="form-actions">
            <span class="spacer"></span>
            @if (count() && !mode()) { <span class="muted small">先選上面一種處理方式</span> }
            <button type="button" class="btn btn--ghost" (click)="cancelDelete()">取消</button>
            <button type="button" class="btn btn--danger" [disabled]="count() && !mode()" (click)="confirmDelete()">刪除帳本</button>
          </div>
        </div>
      </app-modal>
    }
  `,
})
export class BookEditor implements OnInit {
  /** 有值 = 編輯；沒有 = 新增 */
  readonly book = input<Book>();
  /** 一打開就直接進入刪除確認 */
  readonly startDeleting = input(false);
  readonly closed = output<void>();
  /** 新增完成時送出新帳本 */
  readonly created = output<Book>();
  /** 刪除完成時送出被刪的 id */
  readonly removed = output<string>();

  protected readonly ledger = inject(LedgerStore);
  private readonly ui = inject(UiService);

  protected readonly icons = BOOK_ICONS;
  protected readonly colors = BOOK_COLORS;

  protected readonly name = signal('');
  protected readonly icon = signal(BOOK_ICONS[0]);
  protected readonly color = signal(BOOK_COLORS[0]);
  protected readonly error = signal('');

  protected readonly deleting = signal(false);
  /** 有帳時一定要自己選：搬走或一起刪（不預設，避免以為刪掉了其實是搬走） */
  protected readonly mode = signal<'move' | 'delete' | ''>('');
  protected readonly moveTo = signal('');

  protected readonly index = computed(() => this.ledger.books().findIndex((b) => b.id === this.book()?.id));
  protected readonly others = computed(() => this.ledger.books().filter((b) => b.id !== this.book()?.id));
  private readonly bookTx = computed(() => {
    const b = this.book();
    return b ? this.ledger.inBook(this.ledger.transactions(), b.id) : [];
  });
  protected readonly count = computed(() => this.bookTx().length);
  protected readonly total = computed(() =>
    this.bookTx().reduce((sum, t) => sum + (t.type === 'expense' ? t.amount : 0), 0),
  );

  ngOnInit(): void {
    const b = this.book();
    if (b) {
      this.name.set(b.name);
      this.icon.set(b.icon);
      this.color.set(b.color);
      if (this.startDeleting() && this.ledger.books().length > 1) this.startDelete();
    } else {
      this.color.set(this.ledger.nextBookColor());
      this.icon.set(BOOK_ICONS[this.ledger.books().length % BOOK_ICONS.length]);
    }
  }

  protected save(): void {
    const name = this.name().trim();
    if (!name) return this.error.set('請輸入帳本名稱');
    const b = this.book();
    if (this.ledger.books().some((x) => x.name === name && x.id !== b?.id)) {
      return this.error.set('已經有同名的帳本囉');
    }
    if (b) {
      this.ledger.updateBook(b.id, { name, icon: this.icon(), color: this.color() });
      this.ui.notify('帳本已更新');
    } else {
      const created = this.ledger.addBook({ name, icon: this.icon(), color: this.color() });
      this.ui.notify(`已建立「${name}」`);
      this.created.emit(created);
    }
    this.closed.emit();
  }

  protected startDelete(): void {
    this.mode.set('');
    this.moveTo.set(this.others()[0]?.id ?? '');
    this.deleting.set(true);
  }

  protected cancelDelete(): void {
    if (this.startDeleting()) this.closed.emit();
    else this.deleting.set(false);
  }

  protected confirmDelete(): void {
    const b = this.book();
    if (!b) return;
    const n = this.count();
    if (n && !this.mode()) return;
    const move = n && this.mode() === 'move' ? this.moveTo() : null;
    this.ledger.removeBook(b.id, move);
    if (move) this.ui.notify(`已刪除「${b.name}」，${n} 筆帳搬到「${this.ledger.book(move).name}」`);
    else if (n) this.ui.notify(`已刪除「${b.name}」和裡面的帳`);
    else this.ui.notify(`已刪除「${b.name}」`);
    this.removed.emit(b.id);
    this.closed.emit();
  }
}
