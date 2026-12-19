import { Component, computed, inject, output, signal } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import { categoryById } from '../../core/data/categories';
import { PayerId } from '../../core/models/family';
import { ImportRow, readLedgerCsv, toDraft, txKey } from '../../core/utils/csv-import';
import { monthLabel, monthOf } from '../../core/utils/date';

@Component({
  selector: 'app-csv-import',
  imports: [Modal, TwdPipe],
  template: `
    <app-modal title="匯入 CSV" (closed)="closed.emit()">
      <div class="form">
        <div class="field">
          <span>選擇 CSV 檔</span>
          <label class="file-pick">
            <input type="file" accept=".csv,text/csv" (change)="pick($event)" />
            <span class="btn btn--ghost btn--small">📂 選擇檔案</span>
            <span class="file-pick__name" [class.muted]="!fileName()">{{ fileName() || '還沒選擇檔案' }}</span>
          </label>
          <small class="hint">支援記帳 App 匯出的格式：日期、帳戶、主分類、子分類、金額、收入/支出、備忘文字。</small>
        </div>
        @if (error()) { <p class="form-error">{{ error() }}</p> }

        @if (rows().length) {
          <div class="field-row">
            <label class="field">
              <span>月份</span>
              <select [value]="month()" (change)="month.set(val($event))">
                <option value="">全部月份</option>
                @for (m of months(); track m) { <option [value]="m" [selected]="m === month()">{{ label(m) }}</option> }
              </select>
            </label>
            <label class="field">
              <span>付款人</span>
              <select (change)="payer.set($any(val($event)))">
                @for (p of settings.payerOptions(); track p.id) {
                  <option [value]="p.id" [selected]="p.id === payer()">{{ p.label }}</option>
                }
              </select>
            </label>
          </div>

          <fieldset class="field">
            <legend>帳戶 → 匯入到哪本帳本</legend>
            <div class="import-map">
              @for (a of monthAccounts(); track a.name) {
                <span class="import-map__from">{{ a.name }} <small class="muted">{{ a.count }} 筆</small></span>
                <span aria-hidden="true">→</span>
                <select [attr.aria-label]="a.name + ' 匯入到'" (change)="setTarget(a.name, val($event))"
                  [class.import-map__skip]="!target(a.name)" [class.import-map__new]="target(a.name).startsWith('new:')">
                  @for (b of ledger.books(); track b.id) {
                    <option [value]="b.id" [selected]="target(a.name) === b.id">{{ b.icon }} {{ b.name }}</option>
                  }
                  @if (!hasBook(a.name)) {
                    <option [value]="'new:' + a.name" [selected]="target(a.name) === 'new:' + a.name">＋ 建立「{{ a.name }}」</option>
                  }
                  <option value="" [selected]="!target(a.name)">不匯入</option>
                </select>
              }
            </div>
            <small class="hint">名稱相同的會自動對好；選「不匯入」就跳過那個帳戶。</small>
          </fieldset>

          <div class="import-summary">
            <b>{{ fresh().length }}</b> 筆待匯入，支出 {{ freshExpense() | twd }}
            @if (dupes()) { <span class="muted">（{{ dupes() }} 筆已在帳本中，會略過）</span> }
          </div>

          <ul class="import-preview">
            @for (r of fresh().slice(0, 50); track $index) {
              <li>
                <span class="muted">{{ r.date.slice(5).replace('-', '/') }}</span>
                <span>{{ cat(r.categoryId).icon }} {{ r.note || cat(r.categoryId).name }}</span>
                <span class="muted import-preview__src">{{ r.source }}</span>
                <b [class.income]="r.type === 'income'">{{ r.amount | twd }}</b>
              </li>
            }
            @if (fresh().length > 50) { <li class="muted">…還有 {{ fresh().length - 50 }} 筆</li> }
          </ul>

          <div class="form-actions">
            <button type="button" class="btn btn--primary" [disabled]="!fresh().length" (click)="run()">
              匯入 {{ fresh().length }} 筆
            </button>
            <button type="button" class="btn btn--ghost" (click)="closed.emit()">取消</button>
          </div>
        }
      </div>
    </app-modal>
  `,
})
export class CsvImport {
  protected readonly ledger = inject(LedgerStore);
  private readonly ui = inject(UiService);
  protected readonly settings = inject(SettingsStore);
  readonly closed = output<void>();

  protected readonly rows = signal<ImportRow[]>([]);
  protected readonly error = signal('');
  /** 帳戶名稱 → 帳本 id、'new:名稱'（建立新帳本）或 ''（不匯入）；沒設定過的用預設 */
  private readonly targets = signal<Record<string, string>>({});
  protected readonly month = signal('');
  protected readonly payer = signal<PayerId>('shared');

  protected readonly months = computed(() => [...new Set(this.rows().map((r) => monthOf(r.date)))].sort().reverse());

  private readonly inMonth = computed(() => this.rows().filter((r) => !this.month() || monthOf(r.date) === this.month()));

  /** 這個月份裡出現的帳戶與筆數 */
  protected readonly monthAccounts = computed(() => {
    const map = new Map<string, number>();
    for (const r of this.inMonth()) map.set(r.account || '（無帳戶）', (map.get(r.account || '（無帳戶）') ?? 0) + 1);
    return [...map.entries()].map(([name, count]) => ({ name, count }));
  });

  protected hasBook(account: string): boolean {
    return this.ledger.books().some((b) => b.name === account);
  }

  /** 預設：同名帳本 → 那本；沒有 → 建立同名新帳本 */
  protected target(account: string): string {
    const set = this.targets()[account];
    if (set !== undefined) return set;
    return this.ledger.books().find((b) => b.name === account)?.id ?? `new:${account}`;
  }

  protected setTarget(account: string, value: string): void {
    this.targets.update((t) => ({ ...t, [account]: value }));
  }

  private readonly selected = computed(() => {
    this.targets();
    this.ledger.books();
    return this.inMonth().filter((r) => this.target(r.account || '（無帳戶）') !== '');
  });

  /** 扣掉帳本裡已有的（同一筆出現幾次就扣幾次） */
  protected readonly fresh = computed(() => {
    const existing = new Map<string, number>();
    for (const tx of this.ledger.transactions()) existing.set(txKey(tx), (existing.get(txKey(tx)) ?? 0) + 1);
    return this.selected().filter((r) => {
      const key = txKey(r);
      const n = existing.get(key) ?? 0;
      if (n > 0) {
        existing.set(key, n - 1);
        return false;
      }
      return true;
    });
  });
  protected readonly dupes = computed(() => this.selected().length - this.fresh().length);
  protected readonly freshExpense = computed(() =>
    this.fresh().filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0),
  );

  protected readonly fileName = signal('');

  protected async pick(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.fileName.set(file?.name ?? '');
    this.error.set('');
    this.rows.set([]);
    if (!file) return;
    try {
      const rows = readLedgerCsv(await file.text());
      if (!rows.length) throw new Error('檔案裡沒有可以匯入的資料');
      this.rows.set(rows);
      this.targets.set({});
      this.month.set(this.months()[0] ?? '');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : '無法讀取這個檔案');
    }
  }

  protected run(): void {
    const payer = this.payer();
    // 先建立需要的新帳本
    const resolved = new Map<string, string>();
    for (const { name } of this.monthAccounts()) {
      const t = this.target(name);
      if (t.startsWith('new:')) {
        const existing = this.ledger.books().find((b) => b.name === t.slice(4));
        const book = existing ?? this.ledger.addBook({ name: t.slice(4), icon: '📒', color: this.ledger.nextBookColor() });
        resolved.set(name, book.id);
      } else if (t) {
        resolved.set(name, t);
      }
    }
    const drafts = this.fresh().map((r) => ({ ...toDraft(r, payer), bookId: resolved.get(r.account || '（無帳戶）') }));
    const n = this.ledger.addMany(drafts);
    const books = new Set(drafts.map((d) => d.bookId)).size;
    this.ui.notify(books > 1 ? `已匯入 ${n} 筆到 ${books} 本帳本` : `已匯入 ${n} 筆`);
    this.closed.emit();
  }

  protected cat = categoryById;
  protected label = monthLabel;
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
}
