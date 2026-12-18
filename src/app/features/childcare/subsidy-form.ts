import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { UiService } from '../../core/services/ui.service';
import { Subsidy, SubsidyKind } from '../../core/models/childcare';
import { monthOf, todayStr } from '../../core/utils/date';

type KindEdit = 'none' | 'add' | 'rename';

@Component({
  selector: 'app-subsidy-form',
  imports: [Modal],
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
            <button type="button" class="btn btn--ghost btn--small" (click)="startRename()">✏️ 改名</button>
          </div>
          <small class="hint">名稱跟著補助類型；改名會一起更新這個類型的其他補助。</small>
        </div>

        <div class="field-row">
          <label class="field">
            <span>起始日期</span>
            <input type="date" [value]="startDate()" (input)="startDate.set(val($event))" />
          </label>
          <label class="field">
            <span>金額</span>
            <input type="text" inputmode="numeric" autocomplete="off" [value]="amountText()" (input)="onAmount($event)" placeholder="例如：13,000" />
          </label>
        </div>

        <label class="field">
          <span>備註</span>
          <input type="text" [value]="note()" (input)="note.set(val($event))" placeholder="例如：區公所送件、案號…" />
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

  protected readonly meta = computed(() => this.store.kindMeta(this.kind()));

  ngOnInit(): void {
    const s = this.subsidy();
    if (!s) return;
    this.kind.set(s.kind);
    this.startDate.set(s.startDate ?? `${s.period}-01`);
    this.amount.set(s.amount);
    this.note.set(s.note);
  }

  /** 金額顯示千分位逗號，例如 13,000 */
  protected amountText(): string {
    const n = this.amount();
    return n ? n.toLocaleString('en-US') : '';
  }

  /** 只保留數字並即時加上千分位；游標維持在同一個數字後面 */
  protected onAmount(e: Event): void {
    const el = e.target as HTMLInputElement;
    const caret = el.selectionStart ?? el.value.length;
    const digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
    const digits = el.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
    this.amount.set(digits ? Number(digits) : null);
    const text = digits ? Number(digits).toLocaleString('en-US') : '';
    el.value = text;
    let pos = 0;
    for (let seen = 0; pos < text.length && seen < digitsBefore; pos++) if (/\d/.test(text[pos])) seen++;
    el.setSelectionRange(pos, pos);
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
    this.kindEdit.set('add');
  }

  protected startRename(): void {
    this.kindDraft.set(this.meta().label);
    this.kindEdit.set('rename');
  }

  protected confirmKind(): void {
    const label = this.kindDraft().trim();
    if (!label) return;
    if (this.kindEdit() === 'add') {
      this.kind.set(this.store.addKind(label).id);
      this.ui.notify('已新增類型 ✨');
    } else {
      this.store.renameKind(this.kind(), label);
      this.ui.notify('類型已改名');
    }
    this.kindEdit.set('none');
  }

  protected removeKind(): void {
    this.store.removeKind(this.kind());
    this.kind.set(this.kinds()[0]?.id ?? 'other');
    this.kindEdit.set('none');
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
