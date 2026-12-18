import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { DatePicker } from '../../shared/components/date-picker';
import { Modal } from '../../shared/components/modal';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { UiService } from '../../core/services/ui.service';
import {
  AccountOwner,
  BANK_SUGGESTIONS,
  Subsidy,
  SUBSIDY_ICONS,
  SubsidyKind,
} from '../../core/models/childcare';
import { MoneyInput } from '../../shared/directives/money-input';
import { monthOf, todayStr } from '../../core/utils/date';

type KindEdit = 'none' | 'add' | 'rename';

@Component({
  selector: 'app-subsidy-form',
  imports: [Modal, MoneyInput, DatePicker],
  template: `
    <app-modal [title]="subsidy() ? '編輯補助' : '新增補助／津貼'" (closed)="closed.emit()">
      <div class="form">
        <fieldset class="field">
          <legend>補助類型</legend>
          <div class="chip-grid">
            @for (k of kinds(); track k.id) {
              <button type="button" class="cat-chip" [class.on]="kind() === k.id" (click)="pickKind(k.id)">
                <span class="cat-chip__icon">{{ k.icon }}</span>{{ k.label }}
              </button>
            }
            <button type="button" class="cat-chip cat-chip--add" [class.on]="kindEdit() === 'add'" (click)="startAdd()">
              <span class="cat-chip__icon">＋</span>新增類型
            </button>
          </div>

          @if (kindEdit() !== 'none') {
            <div class="icon-pick" role="radiogroup" aria-label="類型圖示">
              @for (ic of icons; track ic) {
                <button type="button" class="icon-pick__btn" role="radio" [class.on]="kindIcon() === ic"
                  [attr.aria-checked]="kindIcon() === ic" (click)="kindIcon.set(ic)">{{ ic }}</button>
              }
            </div>
            <div class="kind-edit">
              <input
                type="text"
                [placeholder]="kindEdit() === 'add' ? '新類型名稱，例如：托育準公共加碼' : '類型的新名稱'"
                [value]="kindDraft()"
                (input)="kindDraft.set(val($event))"
                (keydown.enter)="confirmKind()"
                aria-label="類型名稱"
              />
              <button type="button" class="btn btn--primary btn--small" (click)="confirmKind()">
                {{ kindEdit() === 'add' ? '加入' : '儲存' }}
              </button>
              <button type="button" class="btn btn--ghost btn--small" (click)="kindEdit.set('none')">取消</button>
              @if (kindEdit() === 'rename' && store.canRemoveKind(kind())) {
                <button type="button" class="btn btn--ghost btn--small danger" (click)="removeKind()">刪除類型</button>
              }
            </div>
          } @else if (meta().hint) {
            <small class="hint">💡 {{ meta().hint }} 金額與資格請以政府最新公告為準。</small>
          }
        </fieldset>

        <div class="field">
          <span>名稱</span>
          <div class="kind-name">
            <input type="text" [value]="meta().label" readonly aria-label="名稱（依補助類型）" />
            <button type="button" class="btn btn--ghost btn--small" (click)="startRename()">✏️ 改名／圖示</button>
          </div>
          <small class="hint">名稱跟著補助類型；改名會一起更新這個類型的其他補助。</small>
        </div>

        <fieldset class="field">
          <legend>入帳帳戶 <small class="hint">（哪家銀行、誰的戶頭）</small></legend>
          <div class="chip-row">
            @for (a of store.accounts(); track a.id) {
              <button type="button" class="chip" [class.on]="accountId() === a.id" [attr.aria-pressed]="accountId() === a.id"
                (click)="accountId.set(accountId() === a.id ? '' : a.id)">🏦 {{ store.accountLabel(a.id) }}</button>
            }
            <button type="button" class="chip chip--dashed" [class.on]="addingAccount()" (click)="startAddAccount()">＋ 新增帳戶</button>
          </div>
          @if (addingAccount()) {
            <div class="account-edit">
              <input type="text" list="bank-list" [value]="bankDraft()" (input)="bankDraft.set(val($event))"
                (keydown.enter)="confirmAccount()" placeholder="銀行，例如：郵局、中國信託" aria-label="銀行名稱" />
              <datalist id="bank-list">
                @for (b of banks; track b) { <option [value]="b"></option> }
              </datalist>
              <div class="chip-row" role="radiogroup" aria-label="誰的戶頭">
                @for (o of owners(); track o.id) {
                  <button type="button" class="chip chip--small" role="radio" [class.on]="ownerDraft() === o.id"
                    [attr.aria-checked]="ownerDraft() === o.id" (click)="ownerDraft.set(o.id)">{{ o.label }}的戶頭</button>
                }
              </div>
              <div class="account-edit__actions">
                <button type="button" class="btn btn--primary btn--small" (click)="confirmAccount()">加入</button>
                <button type="button" class="btn btn--ghost btn--small" (click)="addingAccount.set(false)">取消</button>
              </div>
            </div>
          } @else if (accountId() && store.canRemoveAccount(accountId()) ) {
            <button type="button" class="link-btn danger" (click)="removeAccount()">刪除這個帳戶</button>
          }
        </fieldset>

        <div class="field-row">
          <div class="field">
            <span>起始日期</span>
            <app-date-picker [(value)]="startDate" label="起始日期" />
          </div>
          <label class="field">
            <span>金額</span>
            <input appMoney [money]="amount()" (moneyChange)="amount.set($event)" placeholder="例如：13,000" />
          </label>
        </div>

        <label class="field">
          <span>備註</span>
          <input type="text" [value]="note()" (input)="note.set(val($event))" placeholder="例如：區公所送件、案號…" />
        </label>

        @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
        <div class="form-actions">
          @if (subsidy()) {
            <button type="button" class="btn btn--ghost danger" (click)="remove()">刪除</button>
          }
          <span class="spacer"></span>
          <button type="button" class="btn btn--ghost" (click)="closed.emit()">取消</button>
          <button type="button" class="btn btn--primary" (click)="save()">儲存</button>
        </div>
      </div>
    </app-modal>
  `,
})
export class SubsidyForm implements OnInit {
  readonly subsidy = input<Subsidy>();
  readonly closed = output<void>();

  protected readonly store = inject(ChildcareStore);
  private readonly ui = inject(UiService);

  protected readonly kinds = this.store.subsidyKinds;

  protected readonly kind = signal<SubsidyKind>('parenting-allowance');
  protected readonly startDate = signal(todayStr());
  protected readonly amount = signal<number | null>(null);
  protected readonly note = signal('');
  protected readonly error = signal('');

  protected readonly kindEdit = signal<KindEdit>('none');
  protected readonly kindDraft = signal('');
  protected readonly kindIcon = signal('✨');
  protected readonly icons = SUBSIDY_ICONS;

  protected readonly accountId = signal('');
  protected readonly addingAccount = signal(false);
  protected readonly bankDraft = signal('');
  protected readonly ownerDraft = signal<AccountOwner>('mom');
  protected readonly banks = BANK_SUGGESTIONS;
  protected readonly owners = computed<{ id: AccountOwner; label: string }[]>(() =>
    (['dad', 'mom', 'baby'] as const).map((id) => ({ id, label: this.store.ownerName(id) })),
  );

  protected readonly meta = computed(() => this.store.kindMeta(this.kind()));

  ngOnInit(): void {
    const s = this.subsidy();
    if (!s) return;
    this.kind.set(s.kind);
    this.startDate.set(s.startDate ?? `${s.period}-01`);
    this.amount.set(s.amount);
    this.note.set(s.note);
    this.accountId.set(s.accountId ?? '');
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected pickKind(kind: SubsidyKind): void {
    this.kind.set(kind);
    this.kindEdit.set('none');
  }

  protected startAdd(): void {
    this.kindDraft.set('');
    this.kindIcon.set('✨');
    this.kindEdit.set('add');
  }

  protected startRename(): void {
    this.kindDraft.set(this.meta().label);
    this.kindIcon.set(this.meta().icon);
    this.kindEdit.set('rename');
  }

  protected confirmKind(): void {
    const label = this.kindDraft().trim();
    if (!label) return;
    if (this.kindEdit() === 'add') {
      this.kind.set(this.store.addKind(label, this.kindIcon()).id);
      this.ui.notify('已新增類型 ✨');
    } else {
      this.store.renameKind(this.kind(), label, this.kindIcon());
      this.ui.notify('類型已更新');
    }
    this.kindEdit.set('none');
  }

  protected removeKind(): void {
    this.store.removeKind(this.kind());
    this.kind.set(this.kinds()[0]?.id ?? 'other');
    this.kindEdit.set('none');
  }

  protected startAddAccount(): void {
    this.bankDraft.set('');
    this.ownerDraft.set('mom');
    this.addingAccount.set(true);
  }

  protected confirmAccount(): void {
    const bank = this.bankDraft().trim();
    if (!bank) return;
    this.accountId.set(this.store.addAccount(bank, this.ownerDraft()).id);
    this.addingAccount.set(false);
  }

  protected removeAccount(): void {
    this.store.removeAccount(this.accountId());
    this.accountId.set('');
  }

  protected remove(): void {
    const sub = this.subsidy();
    if (!sub || !confirm(`確定刪除「${sub.title}」？`)) return;
    this.store.removeSubsidy(sub.id);
    this.ui.notify('已刪除');
    this.closed.emit();
  }

  protected save(): void {
    const amount = Number(this.amount());
    if (!amount || amount <= 0) return this.error.set('請輸入補助金額');
    if (!this.startDate()) return this.error.set('請選擇起始日期');
    const existing = this.subsidy();
    this.store.saveSubsidy(
      {
        kind: this.kind(),
        title: this.meta().label,
        period: monthOf(this.startDate()),
        startDate: this.startDate(),
        amount,
        accountId: this.accountId() || undefined,
        status: existing?.status ?? 'planned',
        appliedDate: existing?.appliedDate,
        note: this.note().trim(),
      },
      existing?.id,
    );
    this.ui.notify(existing ? '補助已更新 ✨' : '補助已加入追蹤 🎁');
    this.closed.emit();
  }
}
