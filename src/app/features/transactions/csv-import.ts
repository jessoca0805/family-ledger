import { Component, computed, inject, output, signal } from '@angular/core';
import { Modal } from '../../shared/components/modal';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import { categoryById } from '../../core/data/categories';
import { PayerId } from '../../core/models/family';
import { Transaction } from '../../core/models/ledger';
import { accountOf, ImportRow, readLedgerCsv, toDraft, txKey } from '../../core/utils/csv-import';
import { monthLabel, monthOf } from '../../core/utils/date';
import { EmojiIcon } from '../../shared/components/emoji-icon';

@Component({
  selector: 'app-csv-import',
  imports: [EmojiIcon, Modal, TwdPipe],
  template: `
    <app-modal title="匯入 CSV" [fixed]="true" (closed)="closed.emit()">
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
          <label class="field import-month">
            <span>月份</span>
            <select [value]="month()" (change)="month.set(val($event))">
              <option value="">全部月份</option>
              @for (m of months(); track m) { <option [value]="m" [selected]="m === month()">{{ label(m) }}</option> }
            </select>
          </label>

          <fieldset class="field">
            <legend>每個帳戶要匯到哪、誰付的</legend>
            <div class="import-all">
              <span>付款人全部設成：</span>
              @for (p of settings.payerOptions(); track p.id) {
                <button type="button" class="chip chip--small" [class.on]="allPayer() === p.id" (click)="setAllPayers(p.id)">
                  {{ p.id === 'shared' ? '共同' : p.label }}
                </button>
              }
            </div>
            <table class="import-map">
              <thead>
                <tr><th scope="col">CSV 帳戶</th><th scope="col" class="import-map__n">筆數</th><th scope="col">匯入到</th><th scope="col">付款人</th></tr>
              </thead>
              <tbody>
                @for (a of monthAccounts(); track a.name) {
                  <tr [class.import-map__off]="!target(a.name)">
                    <th scope="row" class="import-map__from">
                      {{ a.name }}<small class="muted import-map__count">{{ a.count }} 筆</small>
                    </th>
                    <td class="import-map__n">{{ a.count }}</td>
                    <td>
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
                    </td>
                    <td>
                      <select [attr.aria-label]="a.name + ' 付款人'" [disabled]="!target(a.name)"
                        (change)="setPayer(a.name, $any(val($event)))">
                        @for (p of settings.payerOptions(); track p.id) {
                          <option [value]="p.id" [selected]="payerOf(a.name) === p.id">{{ p.label }}</option>
                        }
                      </select>
                      @if (payerHint(a.name); as h) { <small class="import-map__why">{{ h }}</small> }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            <small class="hint">帳本名稱相同的會自動對好；付款人會記住上次選的。選「不匯入」就跳過那個帳戶。</small>
          </fieldset>

          <div class="import-summary">
            <b>{{ fresh().length }}</b> 筆待匯入，支出 {{ freshExpense() | twd }}
            @if (dupes()) { <span class="muted">（{{ dupes() }} 筆已在帳本中，會略過）</span> }
          </div>

          @if (dupeBooks().length) {
            <div class="import-dupes">
              <p class="small">
                已經在：
                @for (b of dupeBooks(); track b.id) { <span class="import-dupes__book"><app-emoji [icon]="b.icon" /> {{ b.name }} {{ b.count }} 筆</span> }
              </p>
              @if (misplaced().length) {
                <p class="small muted">其中 {{ misplaced().length }} 筆不在這次要匯入的帳本裡（例如之前刪除帳本時，帳被搬到了別本）。</p>
                <button type="button" class="btn btn--ghost btn--small" (click)="moveMisplaced()">
                  把這 {{ misplaced().length }} 筆搬到「{{ misplacedTargets() }}」
                </button>
              }
            </div>
          }

          <ul class="import-preview">
            @for (r of fresh().slice(0, 50); track $index) {
              <li>
                <span class="muted">{{ r.date.slice(5).replace('-', '/') }}</span>
                <span><app-emoji [icon]="cat(r.categoryId).icon" /> {{ r.note || cat(r.categoryId).name }}</span>
                <span class="muted import-preview__src">{{ r.source }}</span>
                <b [class.income]="r.type === 'income'">{{ r.amount | twd }}</b>
              </li>
            }
            @if (fresh().length > 50) { <li class="muted">…還有 {{ fresh().length - 50 }} 筆</li> }
          </ul>

          <div class="form-actions import-actions">
            <button type="button" class="btn btn--primary" [disabled]="!fresh().length" (click)="run()">
              匯入 {{ fresh().length }} 筆
            </button>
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
  /** 這次匯入手動改過的付款人（帳戶名稱 → 付款人） */
  private readonly payers = signal<Record<string, PayerId>>({});

  protected readonly months = computed(() => [...new Set(this.rows().map((r) => monthOf(r.date)))].sort().reverse());

  private readonly inMonth = computed(() => this.rows().filter((r) => !this.month() || monthOf(r.date) === this.month()));

  /** 這個月份裡出現的帳戶與筆數 */
  protected readonly monthAccounts = computed(() => {
    const map = new Map<string, number>();
    for (const r of this.inMonth()) map.set(accountOf(r), (map.get(accountOf(r)) ?? 0) + 1);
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

  /** 沒選過：帳戶名稱裡有爸爸／媽媽的名字就是那個人，其他是共同帳戶 */
  private guessPayer(account: string): PayerId {
    const { dadName, momName } = this.settings.settings();
    if (dadName && account.includes(dadName)) return 'dad';
    if (momName && account.includes(momName)) return 'mom';
    return 'shared';
  }

  protected payerOf(account: string): PayerId {
    return this.payers()[account] ?? this.ui.importPayers()[account] ?? this.guessPayer(account);
  }

  protected payerHint(account: string): string {
    if (this.payers()[account]) return '';
    return this.ui.importPayers()[account] ? '上次選的' : '預設';
  }

  protected setPayer(account: string, payer: PayerId): void {
    this.payers.update((p) => ({ ...p, [account]: payer }));
  }

  /** 要匯入的帳戶都設成同一個付款人時，亮起那顆按鈕 */
  protected readonly allPayer = computed<PayerId | ''>(() => {
    const ids = new Set(this.monthAccounts().filter((a) => this.target(a.name)).map((a) => this.payerOf(a.name)));
    return ids.size === 1 ? [...ids][0] : '';
  });

  protected setAllPayers(payer: PayerId): void {
    this.payers.update((p) => ({ ...p, ...Object.fromEntries(this.monthAccounts().map((a) => [a.name, payer])) }));
  }

  private readonly selected = computed(() => {
    this.targets();
    this.ledger.books();
    return this.inMonth().filter((r) => this.target(accountOf(r)) !== '');
  });

  /** 檔案裡所有的帳戶名稱 */
  private readonly fileAccounts = computed(() => new Set(this.rows().map(accountOf)));

  /**
   * 帳本裡這筆帳算不算是 CSV 這個帳戶的那一筆：-1 不算；數字越小越優先。
   * 有記帳戶的只對同一個帳戶；舊資料沒記帳戶，放在「檔案裡另一個帳戶的同名帳本」的不算。
   */
  private matchRank(tx: Transaction, account: string): number {
    if (tx.importAccount) return tx.importAccount === account ? 0 : -1;
    const bookId = this.ledger.bookIdOf(tx);
    const bookName = this.ledger.book(bookId).name;
    if (bookName !== account && this.fileAccounts().has(bookName)) return -1;
    return bookId === this.target(account) ? 1 : 2;
  }

  /** 扣掉帳本裡已有的（同一筆出現幾次就扣幾次），並記下對到哪一筆 */
  private readonly matched = computed(() => {
    const existing = new Map<string, Transaction[]>();
    for (const tx of this.ledger.transactions()) existing.set(txKey(tx), [...(existing.get(txKey(tx)) ?? []), tx]);
    const fresh: ImportRow[] = [];
    const dupes: { row: ImportRow; tx: Transaction }[] = [];
    for (const row of this.selected()) {
      const pool = existing.get(txKey(row)) ?? [];
      let best = -1;
      let bestRank = Infinity;
      pool.forEach((tx, i) => {
        const rank = this.matchRank(tx, accountOf(row));
        if (rank >= 0 && rank < bestRank) [best, bestRank] = [i, rank];
      });
      if (best >= 0) dupes.push({ row, tx: pool.splice(best, 1)[0] });
      else fresh.push(row);
    }
    return { fresh, dupes };
  });
  protected readonly fresh = computed(() => this.matched().fresh);
  protected readonly dupes = computed(() => this.matched().dupes.length);

  /** 已存在的帳在哪幾本帳本 */
  protected readonly dupeBooks = computed(() => {
    const count = new Map<string, number>();
    for (const { tx } of this.matched().dupes) count.set(this.ledger.bookIdOf(tx), (count.get(this.ledger.bookIdOf(tx)) ?? 0) + 1);
    return [...count.entries()].map(([id, n]) => ({ ...this.ledger.book(id), count: n }));
  });

  /** 已存在、但不在這次要匯入的帳本裡的帳 */
  protected readonly misplaced = computed(() =>
    this.matched().dupes.filter(({ row, tx }) => this.target(accountOf(row)) !== this.ledger.bookIdOf(tx)),
  );
  protected readonly misplacedTargets = computed(() =>
    [...new Set(this.misplaced().map(({ row }) => this.targetName(accountOf(row))))].join('」、「'),
  );

  private targetName(account: string): string {
    const t = this.target(account);
    return t.startsWith('new:') ? t.slice(4) : this.ledger.book(t).name;
  }

  /** 把已存在、但在別本的帳搬到要匯入的帳本（需要時先建立新帳本） */
  protected moveMisplaced(): void {
    const items = this.misplaced();
    const resolved = this.resolveTargets();
    const byBook = new Map<string, string[]>();
    for (const { row, tx } of items) {
      const id = resolved.get(accountOf(row));
      if (id) byBook.set(id, [...(byBook.get(id) ?? []), tx.id]);
    }
    for (const [bookId, ids] of byBook) this.ledger.moveToBook(ids, bookId);
    // 舊資料補記帳戶，之後就不會和別的帳戶裡一樣的帳搞混
    for (const { row, tx } of items) if (!tx.importAccount) this.ledger.update(tx.id, { importAccount: accountOf(row) });
    const names = [...byBook.keys()].map((id) => this.ledger.book(id).name).join('」、「');
    this.ui.notify(`已把 ${items.length} 筆搬到「${names}」`);
  }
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
      this.payers.set({});
      this.month.set(this.months()[0] ?? '');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : '無法讀取這個檔案');
    }
  }

  /** 帳戶 → 帳本 id；要建立的新帳本先建好，之後選單也改指向它 */
  private resolveTargets(): Map<string, string> {
    const resolved = new Map<string, string>();
    for (const { name } of this.monthAccounts()) {
      const t = this.target(name);
      if (t.startsWith('new:')) {
        const existing = this.ledger.books().find((b) => b.name === t.slice(4));
        const book = existing ?? this.ledger.addBook({ name: t.slice(4), icon: '📒', color: this.ledger.nextBookColor() });
        resolved.set(name, book.id);
        this.setTarget(name, book.id);
      } else if (t) {
        resolved.set(name, t);
      }
    }
    return resolved;
  }

  protected run(): void {
    const resolved = this.resolveTargets();
    const drafts = this.fresh().map((r) => {
      const account = accountOf(r);
      return { ...toDraft(r, this.payerOf(account)), bookId: resolved.get(account) };
    });
    const remember = Object.fromEntries(
      this.monthAccounts().filter((a) => this.target(a.name)).map((a) => [a.name, this.payerOf(a.name)]),
    );
    this.ui.importPayers.update((p) => ({ ...p, ...remember }));
    const added = this.ledger.addMany(drafts);
    const books = [...new Set(added.map((t) => this.ledger.bookIdOf(t)))];
    this.ui.notify(books.length > 1 ? `已匯入 ${added.length} 筆到 ${books.length} 本帳本` : `已匯入 ${added.length} 筆`);
    // 畫面跳到匯入的月份（全部月份時跳到最新那個月）與帳本，並閃一下最新那筆
    const latest = added.reduce((a, b) => (b.date > a.date ? b : a));
    this.ui.markSaved(latest.id, latest.date, books.length === 1 ? books[0] : 'all');
    this.closed.emit();
  }

  protected cat = categoryById;
  protected label = monthLabel;
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
}
