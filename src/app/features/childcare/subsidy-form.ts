import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { UiService } from '../../core/services/ui.service';
import {
  Subsidy,
  SUBSIDY_KINDS,
  SUBSIDY_STATUS_STEPS,
  SubsidyKind,
  SubsidyStatus,
  subsidyKindMeta,
} from '../../core/models/childcare';
import { monthOf, todayStr } from '../../core/utils/date';

@Component({
  selector: 'app-subsidy-form',
  imports: [Modal],
  template: `
    <app-modal [title]="subsidy() ? '編輯補助' : '新增補助／津貼'" (closed)="closed.emit()">
      <div class="form">
        <fieldset class="field">
          <legend>補助類型</legend>
          <div class="chip-grid">
            @for (k of kinds; track k.id) {
              <button type="button" class="cat-chip" [class.on]="kind() === k.id" (click)="pickKind(k.id)">
                <span class="cat-chip__icon">{{ k.icon }}</span>{{ k.label }}
              </button>
            }
          </div>
          <small class="hint">💡 {{ meta().hint }} 金額與資格請以政府最新公告為準。</small>
        </fieldset>

        <label class="field">
          <span>名稱</span>
          <input type="text" [value]="title()" (input)="title.set(val($event))" />
        </label>

        <div class="field-row">
          <label class="field">
            <span>起始日期</span>
            <input type="date" [value]="startDate()" (input)="startDate.set(val($event))" />
          </label>
          <label class="field">
            <span>金額</span>
            <input type="number" min="0" inputmode="numeric" [value]="amount() ?? ''" (input)="amount.set(+val($event))" />
          </label>
        </div>

        @if (subsidy()?.status !== 'received') {
          <fieldset class="field">
            <legend>目前進度</legend>
            <div class="chip-row">
              @for (s of steps; track s.id) {
                <button type="button" class="chip" [class.on]="status() === s.id" (click)="status.set(s.id)">{{ s.label }}</button>
              }
            </div>
            <small class="hint">「已入帳」請在列表按「入帳」，系統會自動記一筆收入。</small>
          </fieldset>
          @if (status() !== 'planned') {
            <label class="field">
              <span>申請日期</span>
              <input type="date" [value]="appliedDate()" (input)="appliedDate.set(val($event))" />
            </label>
          }
        }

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

  private readonly store = inject(ChildcareStore);
  private readonly ui = inject(UiService);

  protected readonly kinds = SUBSIDY_KINDS;
  protected readonly steps = SUBSIDY_STATUS_STEPS.filter((s) => s.id !== 'received');

  protected readonly kind = signal<SubsidyKind>('parenting-allowance');
  protected readonly title = signal('育兒津貼');
  protected readonly startDate = signal(todayStr());
  protected readonly amount = signal<number | null>(null);
  protected readonly status = signal<SubsidyStatus>('planned');
  protected readonly appliedDate = signal(todayStr());
  protected readonly note = signal('');
  protected readonly error = signal('');

  protected readonly meta = computed(() => subsidyKindMeta(this.kind()));

  ngOnInit(): void {
    const s = this.subsidy();
    if (!s) return;
    this.kind.set(s.kind);
    this.title.set(s.title);
    this.startDate.set(s.startDate ?? `${s.period}-01`);
    this.amount.set(s.amount);
    this.status.set(s.status);
    this.appliedDate.set(s.appliedDate ?? todayStr());
    this.note.set(s.note);
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected pickKind(kind: SubsidyKind): void {
    const wasDefaultTitle = this.title() === this.meta().label || !this.title();
    this.kind.set(kind);
    if (wasDefaultTitle) this.title.set(this.meta().label);
  }

  protected save(): void {
    const amount = Number(this.amount());
    if (!amount || amount <= 0) return this.error.set('請輸入補助金額');
    if (!this.startDate()) return this.error.set('請選擇起始日期');
    const existing = this.subsidy();
    this.store.saveSubsidy(
      {
        kind: this.kind(),
        title: this.title().trim() || this.meta().label,
        period: monthOf(this.startDate()),
        startDate: this.startDate(),
        amount,
        status: existing?.status === 'received' ? 'received' : this.status(),
        appliedDate: this.status() === 'planned' ? undefined : this.appliedDate(),
        note: this.note().trim(),
      },
      existing?.id,
    );
    this.ui.notify(existing ? '補助已更新 ✨' : '補助已加入追蹤 🎁');
    this.closed.emit();
  }
}
