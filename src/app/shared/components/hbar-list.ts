import { Component, computed, input } from '@angular/core';
import { EmojiIcon } from './emoji-icon';
import { TwdPipe } from '../pipes/twd.pipe';

export interface HBarRow {
  icon: string;
  label: string;
  amount: number;
}

/** 單一數列的橫條圖：直接標示金額，hover／focus 顯示佔比 */
@Component({
  selector: 'app-hbar-list',
  imports: [EmojiIcon, TwdPipe],
  template: `
    <ul class="hbar-list" [attr.aria-label]="caption()">
      @for (row of view(); track row.label) {
        <li class="hbar" tabindex="0">
          <span class="hbar__label"><app-emoji [icon]="row.icon" /> {{ row.label }}</span>
          <span class="hbar__track">
            <span class="hbar__fill" [style.width.%]="row.width"></span>
          </span>
          <span class="hbar__value">{{ row.amount | twd }}</span>
          <span class="tooltip" role="tooltip">{{ row.label }}：{{ row.amount | twd }}・佔 {{ row.share }}%</span>
        </li>
      }
    </ul>
  `,
})
export class HBarList {
  readonly rows = input.required<HBarRow[]>();
  readonly caption = input('');
  readonly limit = input(8);

  protected readonly view = computed(() => {
    const all = this.rows();
    const total = all.reduce((s, r) => s + r.amount, 0) || 1;
    let rows = all;
    if (all.length > this.limit()) {
      const head = all.slice(0, this.limit() - 1);
      const rest = all.slice(this.limit() - 1).reduce((s, r) => s + r.amount, 0);
      rows = [...head, { icon: '…', label: '其他', amount: rest }];
    }
    const max = Math.max(...rows.map((r) => r.amount), 1);
    return rows.map((r) => ({
      ...r,
      width: (r.amount / max) * 100,
      share: Math.round((r.amount / total) * 1000) / 10,
    }));
  });
}
