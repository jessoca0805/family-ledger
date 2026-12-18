import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modal } from '../../shared/components/modal';
import { MoneyInput } from '../../shared/directives/money-input';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService, TxEditorState } from '../../core/services/ui.service';
import { BABY_GROUP, categoryById } from '../../core/data/categories';
import { TxType } from '../../core/models/ledger';
import { BeneficiaryId, PayerId } from '../../core/models/family';
import { todayStr } from '../../core/utils/date';

@Component({
  selector: 'app-transaction-form',
  imports: [Modal, FormsModule, MoneyInput],
  template: `
    <app-modal [title]="state().tx ? '編輯這筆帳' : '記一筆'" (closed)="closed.emit()">
      <form class="form" (ngSubmit)="save()">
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
          <legend>分類</legend>
          @for (group of groups(); track group.name) {
            <p class="field__group">{{ group.name }}</p>
            <div class="chip-grid">
              @for (c of group.items; track c.id) {
                <button type="button" class="cat-chip" [class.on]="categoryId() === c.id"
                  (click)="pickCategory(c.id)">
                  <span class="cat-chip__icon">{{ c.icon }}</span>{{ c.name }}
                </button>
              }
            </div>
          }
        </fieldset>

        <div class="field-row">
          <label class="field">
            <span>日期</span>
            <input type="date" name="date" required [ngModel]="date()" (ngModelChange)="date.set($event)" />
          </label>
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
  private readonly ledger = inject(LedgerStore);
  private readonly ui = inject(UiService);

  protected readonly type = signal<TxType>('expense');
  protected readonly amount = signal<number | null>(null);
  protected readonly date = signal(todayStr());
  protected readonly categoryId = signal('');
  protected readonly payer = signal<PayerId>('shared');
  protected readonly beneficiary = signal<BeneficiaryId>('family');
  protected readonly note = signal('');
  protected readonly error = signal('');

  protected readonly groups = computed(() => {
    const map = new Map<string, ReturnType<typeof categoryById>[]>();
    for (const c of this.ledger.categories.filter((c) => c.type === this.type())) {
      map.set(c.group, [...(map.get(c.group) ?? []), c]);
    }
    return [...map.entries()].map(([name, items]) => ({ name, items }));
  });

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
  }

  protected setType(t: TxType): void {
    if (this.type() === t) return;
    this.type.set(t);
    this.categoryId.set('');
  }

  protected pickCategory(id: string): void {
    this.categoryId.set(id);
    if (categoryById(id).group === BABY_GROUP) this.beneficiary.set('baby');
  }

  protected save(): void {
    const amount = Number(this.amount());
    if (!amount || amount <= 0) return this.error.set('請輸入大於 0 的金額');
    if (!this.categoryId()) return this.error.set('請選擇分類');
    if (!this.date()) return this.error.set('請選擇日期');
    const draft = {
      type: this.type(),
      amount,
      date: this.date(),
      categoryId: this.categoryId(),
      payer: this.payer(),
      beneficiary: this.type() === 'income' ? ('family' as const) : this.beneficiary(),
      note: this.note().trim(),
    };
    const tx = this.state().tx;
    if (tx) {
      this.ledger.update(tx.id, draft);
      this.ui.notify('已更新 ✏️');
    } else {
      this.ledger.add(draft);
      this.ui.notify('記好了！🐻');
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
