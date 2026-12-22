import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { EmojiIcon } from '../../shared/components/emoji-icon';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { LedgerStore } from '../../core/stores/ledger.store';
import { UiService } from '../../core/services/ui.service';

/** 設定頁勾選多本帳本後的刪除確認 */
@Component({
  selector: 'app-books-delete',
  imports: [Modal, EmojiIcon, TwdPipe],
  template: `
    <app-modal [title]="'刪除 ' + books().length + ' 本帳本？'" (closed)="closed.emit()">
      <div class="form">
        <p class="books-delete__sum">
          @for (b of books(); track b.id; let last = $last) {
            <span class="books-delete__book"><app-emoji [icon]="b.icon" /> {{ b.name }}（{{ ledger.bookCount(b.id) }} 筆）</span>@if (!last) {、}
          }
          <br />
          @if (count()) {
            合計 <b>{{ count() }} 筆</b>帳，支出 {{ total() | twd }}
          } @else {
            這幾本都還沒有帳，刪除後就不會再出現。
          }
        </p>
        @if (count()) {
          <div class="delete-book__opts" role="radiogroup" aria-label="帳目要怎麼處理">
            <button type="button" class="delete-book__opt" role="radio" [class.on]="mode() === 'move'"
              [attr.aria-checked]="mode() === 'move'" (click)="mode.set('move')">
              <span class="delete-book__radio"></span>
              <span>把 {{ count() }} 筆帳搬到其他帳本<small>帳不會不見，只是換本</small></span>
            </button>
            @if (mode() === 'move') {
              <div class="chip-row delete-book__targets" role="radiogroup" aria-label="搬到哪本帳本">
                @for (o of others(); track o.id) {
                  <button type="button" class="chip chip--small" role="radio" [class.on]="moveTo() === o.id"
                    [attr.aria-checked]="moveTo() === o.id" (click)="moveTo.set(o.id)"><app-emoji [icon]="o.icon" /> {{ o.name }}</button>
                }
              </div>
            }
            <button type="button" class="delete-book__opt" role="radio" [class.on]="mode() === 'delete'"
              [attr.aria-checked]="mode() === 'delete'" (click)="mode.set('delete')">
              <span class="delete-book__radio"></span>
              <span>連同 {{ count() }} 筆帳一起刪除<small class="danger">刪除後只能馬上按「復原」救回來</small></span>
            </button>
          </div>
        }
        <div class="form-actions">
          <span class="spacer"></span>
          @if (count() && !mode()) { <span class="muted small">先選上面一種處理方式</span> }
          <button type="button" class="btn btn--ghost" (click)="closed.emit()">取消</button>
          <button type="button" class="btn btn--danger" [disabled]="!!count() && !mode()" (click)="confirm()">刪除</button>
        </div>
      </div>
    </app-modal>
  `,
})
export class BooksDelete implements OnInit {
  readonly ids = input.required<string[]>();
  readonly closed = output<void>();
  /** 刪除完成 */
  readonly removed = output<void>();

  protected readonly ledger = inject(LedgerStore);
  private readonly ui = inject(UiService);

  protected readonly books = computed(() => this.ledger.books().filter((b) => this.ids().includes(b.id)));
  protected readonly others = computed(() => this.ledger.books().filter((b) => !this.ids().includes(b.id)));
  private readonly txs = computed(() =>
    this.ledger.transactions().filter((t) => this.ids().includes(this.ledger.bookIdOf(t))),
  );
  protected readonly count = computed(() => this.txs().length);
  protected readonly total = computed(() =>
    this.txs().reduce((sum, t) => sum + (t.type === 'expense' ? t.amount : 0), 0),
  );

  /** 有帳時一定要自己選：搬走或一起刪（不預設） */
  protected readonly mode = signal<'move' | 'delete' | ''>('');
  protected readonly moveTo = signal('');

  ngOnInit(): void {
    this.moveTo.set(this.others()[0]?.id ?? '');
  }

  protected confirm(): void {
    const n = this.count();
    if (n && !this.mode()) return;
    const k = this.books().length;
    const move = n && this.mode() === 'move' ? this.moveTo() : null;
    const snap = this.ledger.removeBooks(this.ids(), move);
    if (!snap) return;
    const msg = move
      ? `已刪除 ${k} 本帳本，${n} 筆帳搬到「${this.ledger.book(move).name}」`
      : n
        ? `已刪除 ${k} 本帳本和裡面的 ${n} 筆帳`
        : `已刪除 ${k} 本帳本`;
    this.ui.notify(msg, [
      {
        label: '復原',
        run: () => {
          this.ledger.restoreBooks(snap);
          this.ui.notify('已復原帳本');
        },
      },
    ]);
    this.removed.emit();
    this.closed.emit();
  }
}
