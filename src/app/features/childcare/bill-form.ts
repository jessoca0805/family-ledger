import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { DatePicker } from '../../shared/components/date-picker';
import { Modal } from '../../shared/components/modal';
import { MoneyInput } from '../../shared/directives/money-input';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import { BillItem, ChildcareBill } from '../../core/models/childcare';
import { currentMonth, dayInMonth } from '../../core/utils/date';

const PRESET_ITEMS = ['月費', '註冊費', '餐點費', '尿布／用品費', '延托費', '保險費', '冷氣費', '活動費'];

@Component({
  selector: 'app-bill-form',
  imports: [Modal, TwdPipe, MoneyInput, DatePicker],
  template: `
    <app-modal [title]="bill() ? '編輯托嬰帳單' : '新增托嬰帳單'" (closed)="closed.emit()">
      <div class="form">
        <div class="field-row">
          <div class="field">
            <span>帳單月份</span>
            <app-date-picker mode="month" [value]="month()" (valueChange)="onMonth($event)" label="帳單月份" />
          </div>
          <div class="field">
            <span>繳費期限</span>
            <app-date-picker [(value)]="dueDate" label="繳費期限" />
          </div>
        </div>
        <label class="field">
          <span>托嬰中心／保母</span>
          <input type="text" [value]="providerName()" (input)="providerName.set(val($event))" placeholder="例如：小星星托嬰中心" />
        </label>

        <fieldset class="field">
          <legend>費用項目</legend>
          @for (item of items(); track $index) {
            <div class="item-row">
              <input type="text" [value]="item.label" (input)="patchItem($index, { label: val($event) })" aria-label="項目名稱" />
              <input appMoney [money]="item.amount" (moneyChange)="patchItem($index, { amount: $event ?? 0 })" aria-label="金額" />
              <button type="button" class="icon-btn" (click)="removeItem($index)" aria-label="移除項目">✕</button>
            </div>
          }
          <div class="chip-row">
            @for (p of presets; track p) {
              <button type="button" class="chip chip--small" (click)="addItem(p)">＋{{ p }}</button>
            }
          </div>
        </fieldset>

        <label class="field">
          <span>政府補助直接折抵 <small class="hint">（準公共化補助通常由托嬰中心直接扣除）</small></span>
          <input appMoney [money]="subsidyOffset()" (moneyChange)="subsidyOffset.set($event ?? 0)" />
        </label>

        <div class="calc card tone-butter">
          <div><span>費用合計</span><b>{{ total() | twd }}</b></div>
          <div><span>－ 補助折抵</span><b>{{ offset() | twd }}</b></div>
          <div class="calc__total"><span>＝ 家長應繳</span><b>{{ net() | twd }}</b></div>
        </div>

        <label class="field">
          <span>備註</span>
          <input type="text" [value]="note()" (input)="note.set(val($event))" placeholder="例如：本月請假 3 天" />
        </label>

        @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
        <div class="form-actions">
          <span class="spacer"></span>
          <button type="button" class="btn btn--ghost" (click)="closed.emit()">取消</button>
          <button type="button" class="btn btn--primary" (click)="save()">儲存</button>
        </div>
      </div>
    </app-modal>
  `,
})
export class BillForm implements OnInit {
  readonly bill = input<ChildcareBill>();
  readonly closed = output<void>();

  private readonly store = inject(ChildcareStore);
  private readonly settings = inject(SettingsStore);
  private readonly ui = inject(UiService);

  protected readonly presets = PRESET_ITEMS;
  protected readonly month = signal(currentMonth());
  protected readonly dueDate = signal('');
  protected readonly providerName = signal('');
  protected readonly items = signal<BillItem[]>([]);
  protected readonly subsidyOffset = signal(0);
  protected readonly note = signal('');
  protected readonly error = signal('');

  protected readonly total = computed(() =>
    this.items().reduce((s, i) => s + (Number(i.amount) || 0), 0),
  );
  protected readonly offset = computed(() => Math.min(this.subsidyOffset() || 0, this.total()));
  protected readonly net = computed(() => this.total() - this.offset());

  ngOnInit(): void {
    const b = this.bill();
    const dc = this.settings.settings().daycare;
    this.month.set(b?.month ?? currentMonth());
    this.dueDate.set(b?.dueDate ?? dayInMonth(this.month(), dc.dueDay));
    this.providerName.set(b?.providerName ?? dc.providerName);
    this.items.set((b?.items ?? dc.defaultItems).map((i) => ({ ...i })));
    this.subsidyOffset.set(b?.subsidyOffset ?? dc.defaultSubsidyOffset);
    this.note.set(b?.note ?? '');
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected onMonth(month: string): void {
    this.month.set(month);
    if (month) this.dueDate.set(dayInMonth(month, this.settings.settings().daycare.dueDay));
  }

  protected patchItem(index: number, patch: Partial<BillItem>): void {
    this.items.update((list) => list.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  }

  protected addItem(label: string): void {
    this.items.update((list) => [...list, { label, amount: 0 }]);
  }

  protected removeItem(index: number): void {
    this.items.update((list) => list.filter((_, i) => i !== index));
  }

  protected save(): void {
    if (!this.month()) return this.error.set('請選擇帳單月份');
    const items = this.items().filter((i) => i.label.trim() || i.amount);
    if (!items.length) return this.error.set('至少需要一個費用項目');
    const b = this.bill();
    if (!b && this.store.bills().some((x) => x.month === this.month())) {
      if (!confirm('這個月份已經有帳單了，還要再新增一張嗎？')) return;
    }
    this.store.saveBill(
      {
        month: this.month(),
        dueDate: this.dueDate(),
        providerName: this.providerName().trim(),
        items: items.map((i) => ({ label: i.label.trim() || '費用', amount: Number(i.amount) || 0 })),
        subsidyOffset: this.offset(),
        note: this.note().trim(),
      },
      b?.id,
    );
    this.ui.notify(
      b?.status !== 'paid' ? '帳單已儲存 🏫' : b.linked ? '帳單已更新（帳本裡連到的那筆沒有改）' : '帳單已更新，帳本金額也同步了 ✨',
    );
    this.closed.emit();
  }
}
