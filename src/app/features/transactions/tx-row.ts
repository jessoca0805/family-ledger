import { Component, computed, inject, input } from '@angular/core';
import { EmojiIcon } from '../../shared/components/emoji-icon';
import { Router } from '@angular/router';
import { Transaction } from '../../core/models/ledger';
import { categoryById } from '../../core/data/categories';
import { SettingsStore } from '../../core/stores/settings.store';
import { LedgerStore } from '../../core/stores/ledger.store';
import { UiService } from '../../core/services/ui.service';
import { TwdPipe } from '../../shared/pipes/twd.pipe';

@Component({
  selector: 'app-tx-row',
  imports: [EmojiIcon, TwdPipe],
  template: `
    <button type="button" class="tx-row" (click)="open()">
      <span class="tx-row__icon" [class]="'tone-' + tone()"><app-emoji [icon]="category().icon" /></span>
      <span class="tx-row__main">
        <span class="tx-row__title">
          {{ tx().note || category().name }}
          @if (showBook()) { <span class="book-tag" [style.background]="bookInfo().color">{{ bookInfo().name }}</span> }
          @if (tx().source) { <span class="tag">托育自動</span> }
        </span>
        <span class="tx-row__meta">
          {{ category().name }}・{{ settings.payerLabel(tx().payer) }}{{ tx().type === 'expense' ? '付' : '收' }}
          @if (showDate()) { ・{{ tx().date.slice(5).replace('-', '/') }} }
        </span>
      </span>
      <span class="tx-row__amount" [class.income]="tx().type === 'income'">
        {{ (tx().type === 'income' ? tx().amount : -tx().amount) | twd: true }}
      </span>
    </button>
  `,
})
export class TxRow {
  readonly tx = input.required<Transaction>();
  readonly showDate = input(false);
  /** 在「全部」時顯示所屬帳本標籤 */
  readonly showBook = input(false);

  protected readonly settings = inject(SettingsStore);
  private readonly ledger = inject(LedgerStore);
  protected readonly bookInfo = computed(() => this.ledger.book(this.ledger.bookIdOf(this.tx())));
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);

  protected readonly category = computed(() => categoryById(this.tx().categoryId));
  protected readonly tone = computed(() => {
    const t = this.tx();
    if (t.type === 'income') return 'mint';
    return this.category().group === '寶寶' ? 'pink' : 'peach';
  });

  protected open(): void {
    const tx = this.tx();
    if (tx.source) {
      // 托育模組產生的帳，回到托育頁修改，確保帳單與帳本一致
      this.router.navigate(['/childcare'], {
        queryParams: { tab: tx.source.kind === 'subsidy' ? 'subsidies' : 'bills' },
      });
      this.ui.notify('這筆由托育頁管理，請在這裡修改 🍼');
      return;
    }
    this.ui.openTxEditor({ tx });
  }
}
