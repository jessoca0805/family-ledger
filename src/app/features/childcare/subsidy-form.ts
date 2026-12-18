import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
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
import { currentMonth, todayStr } from '../../core/utils/date';

@Component({
  selector: 'app-subsidy-form',
  imports: [Modal, TwdPipe],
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
            <span>{{ subsidy() ? '所屬月份' : '起始月份' }}</span>
            <input type="month" [value]="period()" (input)="period.set(val($event))" />
          </label>
          <label class="field">
            <span>每期金額</span>
            <input type="number" min="0" inputmode="numeric" [value]="amount() ?? ''" (input)="amount.set(+val($event))" />
          </label>
        </div>

        @if (!subsidy()) {
          <label class="field">
            <span>連續建立幾個月 <small class="hint">（按月發放的津貼可一次建好）</small></span>
            <input type="number" min="1" max="24" [value]="repeat()" (input)="repeat.set(+val($event))" />
          </label>
          @if (repeat() > 1) {
            <p class="hint">將建立 {{ repeat() }} 筆，共 {{ (amount() || 0) * repeat() | twd }}</p>
          }
        }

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
  protected readonly period = signal(currentMonth());
  protected readonly amount = signal<number | null>(null);
  protected readonly repeat = signal(1);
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
    this.period.set(s.period);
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
    if (!this.period()) return this.error.set('請選擇月份');
    const existing = this.subsidy();
    this.store.saveSubsidy(
      {
        kind: this.kind(),
        title: this.title().trim() || this.meta().label,
        period: this.period(),
        amount,
        status: existing?.status === 'received' ? 'received' : this.status(),
        appliedDate: this.status() === 'planned' ? undefined : this.appliedDate(),
        note: this.note().trim(),
      },
      existing?.id,
      this.repeat(),
    );
    this.ui.notify(existing ? '補助已更新 ✨' : '補助已加入追蹤 🎁');
    this.closed.emit();
  }
}
