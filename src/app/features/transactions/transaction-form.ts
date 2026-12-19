import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { DatePicker } from '../../shared/components/date-picker';
import { FormsModule } from '@angular/forms';
import { Modal } from '../../shared/components/modal';
import { MoneyInput } from '../../shared/directives/money-input';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService, TxEditorState } from '../../core/services/ui.service';
import { BABY_GROUP, CATEGORY_ICONS, categoryById } from '../../core/data/categories';
import { TxType } from '../../core/models/ledger';
import { BeneficiaryId, PayerId } from '../../core/models/family';
import { todayStr } from '../../core/utils/date';

@Component({
  selector: 'app-transaction-form',
  imports: [Modal, FormsModule, MoneyInput, DatePicker],
  template: `
    <app-modal [title]="state().tx ? '編輯這筆帳' : '記一筆'" (closed)="closed.emit()">
      <form class="form" (ngSubmit)="save()">
        @if (ledger.books().length > 1) {
          <fieldset class="field">
            <legend class="legend-row"><span>{{ state().tx ? '帳本' : '記在哪本帳本' }}</span>
              @if (!bookId()) { <small class="hint">必選</small> }</legend>
            <div class="chip-row" role="radiogroup" aria-label="帳本">
              @for (b of ledger.books(); track b.id) {
                <button type="button" class="chip" role="radio" [class.on]="bookId() === b.id" [class.chip--need]="!bookId()"
                  [attr.aria-checked]="bookId() === b.id" [style.--book-color]="b.color" (click)="bookId.set(b.id)">{{ b.icon }} {{ b.name }}</button>
              }
            </div>
          </fieldset>
        }
        <div class="segmented" role="radiogroup" aria-label="收支類型">
          <button type="button" [class.on]="type() === 'expense'" (click)="setType('expense')">支出</button>
          <button type="button" [class.on]="type() === 'income'" (click)="setType('income')">收入</button>
        </div>

        <label class="field field--amount">
          <span>金額</span>
          <div class="amount-input">
            <b>$</b>
            <input appMoney name="amount" required
              [ngModel]="amount()" (ngModelChange)="amount.set($event)" placeholder="0" autofocus />
          </div>
        </label>

        <fieldset class="field">
          <legend class="legend-row">
            <span>分類</span>
            <span class="legend-row__actions">
              @if (!managing() && categoryId() && catEdit() === 'none') {
                <button type="button" class="btn btn--ghost btn--small" (click)="startEditCat()">✏️ 改名／圖示</button>
              }
              <button type="button" class="btn btn--small" [class.btn--ghost]="!managing()" [class.btn--primary]="managing()"
                [attr.aria-pressed]="managing()" (click)="toggleManage()">{{ managing() ? '✓ 完成' : '⚙️ 管理分類' }}</button>
            </span>
          </legend>
          @if (managing()) {
            <p class="hint">點分類可改名、換圖示；按 ✕ 刪除。已記的帳不受影響。</p>
          }
          @for (group of groups(); track group.name) {
            <div class="field__group group-head">
              <span>{{ group.name }}</span>
              @if (managing()) {
                <button type="button" class="link-btn danger" (click)="removeGroup(group.name, group.items.length)">刪除群組</button>
              }
            </div>
            <div class="chip-grid">
              @for (c of group.items; track c.id) {
                <span class="cat-chip-wrap">
                  <button type="button" class="cat-chip" [class.on]="!managing() && categoryId() === c.id"
                    [class.is-editing]="managing() && catEdit() === 'edit' && editingId() === c.id"
                    (click)="managing() ? startEditCat(c.id) : pickCategory(c.id)">
                    <span class="cat-chip__icon">{{ c.icon }}</span>{{ c.name }}
                  </button>
                  @if (managing()) {
                    <button type="button" class="cat-chip__del" (click)="removeCat(c.id)" [attr.aria-label]="'刪除分類 ' + c.name">✕</button>
                  }
                </span>
              }
              @if (!group.items.length) { <p class="hint">這個群組還沒有分類</p> }
            </div>
          }
          <div class="chip-grid cat-add-row">
            <button type="button" class="cat-chip cat-chip--add" [class.on]="catEdit() === 'add'" (click)="startAddCat()">
              <span class="cat-chip__icon">＋</span>新增分類
            </button>
            @if (managing()) {
              <button type="button" class="cat-chip cat-chip--add" [class.on]="addingGroup()" (click)="addingGroup.set(!addingGroup())">
                <span class="cat-chip__icon">🗂️</span>新增群組
              </button>
            }
          </div>
          @if (managing() && addingGroup()) {
            <div class="kind-edit">
              <input type="text" [value]="groupName()" (input)="groupName.set($any($event.target).value)"
                (keydown.enter)="$event.preventDefault(); confirmGroup()" placeholder="群組名稱，例如：寵物、學習" aria-label="群組名稱" />
              <button type="button" class="btn btn--primary btn--small" (click)="confirmGroup()">加入</button>
              <button type="button" class="btn btn--ghost btn--small" (click)="addingGroup.set(false)">取消</button>
            </div>
          }

          @if (catEdit() !== 'none') {
            <div class="cat-editor">
              <p class="cat-editor__title">{{ catEdit() === 'add' ? '新增分類' : '修改分類' }}</p>
              <input type="text" [value]="catName()" (input)="catName.set($any($event.target).value)"
                (keydown.enter)="$event.preventDefault(); confirmCat()" placeholder="分類名稱，例如：寵物" aria-label="分類名稱" />
              @if (catEdit() === 'add') {
                <div class="chip-row" role="radiogroup" aria-label="放在哪個群組">
                  @for (g of groups(); track g.name) {
                    <button type="button" class="chip chip--small" role="radio" [class.on]="catGroup() === g.name"
                      [attr.aria-checked]="catGroup() === g.name" (click)="catGroup.set(g.name)">{{ g.name }}</button>
                  }
                </div>
              }
              <div class="icon-pick" role="radiogroup" aria-label="分類圖示">
                @for (ic of icons; track ic) {
                  <button type="button" class="icon-pick__btn" role="radio" [class.on]="catIcon() === ic"
                    [attr.aria-checked]="catIcon() === ic" (click)="catIcon.set(ic)">{{ ic }}</button>
                }
              </div>
              <div class="account-edit__actions">
                <button type="button" class="btn btn--primary btn--small" (click)="confirmCat()">{{ catEdit() === 'add' ? '加入' : '儲存' }}</button>
                <button type="button" class="btn btn--ghost btn--small" (click)="catEdit.set('none')">取消</button>
                @if (catEdit() === 'edit') {
                  <span class="spacer"></span>
                  <button type="button" class="btn btn--ghost btn--small danger" (click)="removeCat(editingId())">刪除分類</button>
                }
              </div>
            </div>
          }
        </fieldset>

        <div class="field-row">
          <div class="field">
            <span>日期</span>
            <app-date-picker [(value)]="date" />
          </div>
        </div>

        <fieldset class="field">
          <legend>{{ type() === 'expense' ? '誰付的' : '誰收到' }}</legend>
          <div class="chip-row">
            @for (p of settings.payerOptions(); track p.id) {
              <button type="button" class="chip" [class.on]="payer() === p.id" (click)="payer.set(p.id)">{{ p.label }}</button>
            }
          </div>
        </fieldset>

        @if (type() === 'expense') {
          <fieldset class="field">
            <legend>花在誰身上</legend>
            <div class="chip-row">
              @for (b of settings.beneficiaryOptions(); track b.id) {
                <button type="button" class="chip" [class.on]="beneficiary() === b.id" (click)="beneficiary.set(b.id)">{{ b.label }}</button>
              }
            </div>
            <small class="hint">「全家」與「寶寶」會列入爸媽的分攤結算</small>
          </fieldset>
        }

        <label class="field">
          <span>備註</span>
          <input type="text" name="note" maxlength="60" placeholder="例如：全聯買菜"
            [ngModel]="note()" (ngModelChange)="note.set($event)" />
        </label>

        @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }

        <div class="form-actions">
          @if (state().tx) {
            <button type="button" class="btn btn--ghost danger" (click)="remove()">刪除</button>
          }
          <span class="spacer"></span>
          <button type="button" class="btn btn--ghost" (click)="closed.emit()">取消</button>
          <button type="submit" class="btn btn--primary">儲存</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class TransactionForm implements OnInit {
  readonly state = input.required<TxEditorState>();
  readonly closed = output<void>();

  protected readonly settings = inject(SettingsStore);
  protected readonly ledger = inject(LedgerStore);
  private readonly ui = inject(UiService);

  protected readonly type = signal<TxType>('expense');
  protected readonly amount = signal<number | null>(null);
  protected readonly date = signal(todayStr());
  protected readonly categoryId = signal('');
  protected readonly payer = signal<PayerId>('shared');
  protected readonly beneficiary = signal<BeneficiaryId>('family');
  protected readonly note = signal('');
  protected readonly error = signal('');
  protected readonly bookId = signal('');

  protected readonly catEdit = signal<'none' | 'add' | 'edit'>('none');
  protected readonly catName = signal('');
  protected readonly catIcon = signal('📦');
  protected readonly catGroup = signal('');
  protected readonly icons = CATEGORY_ICONS;
  /** 管理模式：可刪除分類／群組、新增群組 */
  protected readonly managing = signal(false);
  protected readonly editingId = signal('');
  protected readonly addingGroup = signal(false);
  protected readonly groupName = signal('');

  protected readonly groups = computed(() => this.ledger.groupsFor(this.type()));

  ngOnInit(): void {
    const { tx, preset } = this.state();
    const src = tx ?? preset ?? {};
    if (src.type) this.type.set(src.type);
    if (src.amount) this.amount.set(src.amount);
    if (src.date) this.date.set(src.date);
    if (src.categoryId) this.categoryId.set(src.categoryId);
    if (src.payer) this.payer.set(src.payer);
    if (src.beneficiary) this.beneficiary.set(src.beneficiary);
    if (src.note) this.note.set(src.note);
    this.bookId.set(this.initialBook(tx));
  }

  /** 編輯：原本的帳本；新增：目前看的帳本 → 上次用的帳本 → 只有一本時就是那本 */
  private initialBook(tx?: { bookId?: string }): string {
    const books = this.ledger.books();
    const valid = (id: string | undefined) => (id && books.some((b) => b.id === id) ? id : '');
    if (tx) return this.ledger.bookIdOf(tx);
    return (
      valid(this.state().preset?.bookId) ||
      valid(this.ui.currentBook() === 'all' ? '' : this.ui.currentBook()) ||
      valid(this.ui.lastBook()) ||
      (books.length === 1 ? books[0].id : '')
    );
  }

  protected setType(t: TxType): void {
    if (this.type() === t) return;
    this.type.set(t);
    this.categoryId.set('');
  }

  protected startAddCat(): void {
    const current = this.categoryId() ? categoryById(this.categoryId()).group : '';
    this.catName.set('');
    this.catIcon.set(this.type() === 'income' ? '🪙' : '📦');
    this.catGroup.set(current || (this.groups().at(-1)?.name ?? '其他'));
    this.editingId.set('');
    this.catEdit.set('add');
  }

  protected toggleManage(): void {
    this.managing.update((m) => !m);
    this.catEdit.set('none');
    this.addingGroup.set(false);
  }

  protected confirmGroup(): void {
    const name = this.groupName().trim();
    if (!name) return;
    if (!this.ledger.addGroup(name, this.type())) {
      this.ui.notify('已經有這個群組囉');
      return;
    }
    this.groupName.set('');
    this.addingGroup.set(false);
    this.ui.notify(`已新增群組「${name}」`);
  }

  protected removeGroup(name: string, count: number): void {
    const extra = count ? `和底下 ${count} 個分類` : '';
    if (!confirm(`確定刪除「${name}」群組${extra}？已記的帳不受影響。`)) return;
    if (this.groups().find((g) => g.name === name)?.items.some((c) => c.id === this.categoryId())) this.categoryId.set('');
    this.ledger.removeGroup(name, this.type());
    this.catEdit.set('none');
  }

  protected startEditCat(id = this.categoryId()): void {
    this.editingId.set(id);
    const c = categoryById(id);
    this.catName.set(c.name);
    this.catIcon.set(c.icon);
    this.catEdit.set('edit');
  }

  protected confirmCat(): void {
    const name = this.catName().trim();
    if (!name) return;
    if (this.catEdit() === 'add') {
      const cat = this.ledger.addCategory({ name, icon: this.catIcon(), type: this.type(), group: this.catGroup() });
      this.pickCategory(cat.id);
      this.ui.notify('已新增分類 ✨');
    } else {
      this.ledger.editCategory(this.editingId(), name, this.catIcon());
      this.ui.notify('分類已更新');
    }
    this.catEdit.set('none');
  }

  protected removeCat(id: string): void {
    const c = categoryById(id);
    if (!confirm(`確定刪除分類「${c.name}」？已記的帳不受影響。`)) return;
    this.ledger.removeCategory(id);
    if (this.categoryId() === id) this.categoryId.set('');
    this.catEdit.set('none');
  }

  protected pickCategory(id: string): void {
    if (this.catEdit() === 'edit') this.catEdit.set('none');
    this.categoryId.set(id);
    if (categoryById(id).group === BABY_GROUP) this.beneficiary.set('baby');
  }

  protected save(): void {
    const amount = Number(this.amount());
    if (!amount || amount <= 0) return this.error.set('請輸入大於 0 的金額');
    if (!this.categoryId()) return this.error.set('請選擇分類');
    if (!this.date()) return this.error.set('請選擇日期');
    if (!this.bookId()) return this.error.set('請先選一本帳本');
    const draft = {
      type: this.type(),
      amount,
      date: this.date(),
      categoryId: this.categoryId(),
      payer: this.payer(),
      beneficiary: this.type() === 'income' ? ('family' as const) : this.beneficiary(),
      note: this.note().trim(),
      bookId: this.bookId(),
    };
    this.ui.lastBook.set(this.bookId());
    const tx = this.state().tx;
    if (tx) {
      this.ledger.update(tx.id, draft);
      this.ui.markSaved(tx.id, draft.date, draft.bookId);
      this.ui.notify('已更新 ✏️');
    } else {
      const added = this.ledger.add(draft);
      this.ui.markSaved(added.id, draft.date, draft.bookId);
      const multi = this.ledger.books().length > 1;
      this.ui.notify(multi ? `已記到「${this.ledger.book(draft.bookId).name}」✨` : '記好了！🐻');
    }
    this.closed.emit();
  }

  protected remove(): void {
    const tx = this.state().tx;
    if (!tx || !confirm('確定要刪除這筆帳嗎？')) return;
    this.ledger.remove(tx.id);
    this.ui.notify('已刪除');
    this.closed.emit();
  }
}
