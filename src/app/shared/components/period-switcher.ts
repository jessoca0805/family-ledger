import { Component, computed, input, model } from '@angular/core';
import { currentMonth, monthLabel, shiftMonth } from '../../core/utils/date';

/** 月份／年份切換器：mode="month" 綁 YYYY-MM，mode="year" 綁 YYYY */
@Component({
  selector: 'app-period-switcher',
  template: `
    <div class="period-switcher">
      @if (!isCurrent()) {
        <button type="button" class="period-reset" (click)="reset()">回到現在</button>
      }
      <button type="button" class="icon-btn" (click)="step(-1)" aria-label="上一期">‹</button>
      <span class="period-label" [class.period-label--year]="mode() === 'year'">{{ label() }}</span>
      <button type="button" class="icon-btn" (click)="step(1)" aria-label="下一期">›</button>
    </div>
  `,
})
export class PeriodSwitcher {
  readonly mode = input<'month' | 'year'>('month');
  readonly value = model.required<string>();

  protected readonly label = computed(() =>
    this.mode() === 'month' ? monthLabel(this.value()) : `${this.value()} 年`,
  );

  protected readonly isCurrent = computed(() => this.value() === this.now());

  protected step(delta: number): void {
    const v = this.value();
    this.value.set(this.mode() === 'month' ? shiftMonth(v, delta) : String(Number(v) + delta));
  }

  protected reset(): void {
    this.value.set(this.now());
  }

  private now(): string {
    return this.mode() === 'month' ? currentMonth() : currentMonth().slice(0, 4);
  }
}
