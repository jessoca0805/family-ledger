import { effect, inject, Injectable, signal } from '@angular/core';
import { StorageService } from './storage.service';
import { Transaction, TransactionDraft } from '../models/ledger';
import { Issue, IssuePage, Reporter } from '../models/issue';
import { PayerId } from '../models/family';

export interface TxEditorState {
  /** 有值 = 編輯；沒有 = 新增 */
  tx?: Transaction;
  preset?: Partial<TransactionDraft>;
}

export interface IssueEditorState {
  /** 有值 = 編輯；沒有 = 新增 */
  issue?: Issue;
  /** 新增時預先選好的頁面（從哪一頁打開） */
  page?: IssuePage | '';
}

export interface ToastAction {
  label: string;
  run: () => void;
}

/** 跨頁面的 UI 狀態：記帳表單、問題回報、提示訊息 */
@Injectable({ providedIn: 'root' })
export class UiService {
  private readonly storage = inject(StorageService);

  readonly txEditor = signal<TxEditorState | null>(null);
  readonly issueEditor = signal<IssueEditorState | null>(null);
  /** 回報頁要翻到並閃一下的問題；open = 順便跳出內容視窗 */
  readonly issueFocus = signal<{ id: string; open: boolean } | null>(null);
  /** 這台裝置上次選的「誰記的」 */
  readonly reporter = signal<Reporter | ''>(this.storage.load('ui-reporter', ''));
  /** 最近用過的圖示（帳本、分類、補助類型共用）；只存在這台裝置 */
  readonly recentIcons = signal<string[]>(this.storage.load('ui-recent-icons', []));
  /** 匯入 CSV 時每個帳戶上次選的付款人；只存在這台裝置 */
  readonly importPayers = signal<Record<string, PayerId>>(this.storage.load('ui-import-payers', {}));
  /** 記帳頁目前看的帳本（'all' = 全部）；只存在這台裝置 */
  readonly currentBook = signal<string>(this.storage.load('ui-current-book', 'all'));
  /** 上次記帳用的帳本，在「全部」記一筆時預先選好 */
  readonly lastBook = signal<string>(this.storage.load('ui-last-book', ''));
  /** 最近一次存好的帳（seq 每次加一），讓頁面跳到那筆所在的月份與帳本 */
  readonly saved = signal<{ seq: number; id: string; date: string; bookId: string } | null>(null);
  readonly toast = signal<string>('');
  readonly toastActions = signal<ToastAction[]>([]);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => this.storage.save('ui-current-book', this.currentBook()));
    effect(() => this.storage.save('ui-last-book', this.lastBook()));
    effect(() => this.storage.save('ui-reporter', this.reporter()));
    effect(() => this.storage.save('ui-import-payers', this.importPayers()));
    effect(() => this.storage.save('ui-recent-icons', this.recentIcons()));
  }

  openTxEditor(state: TxEditorState = {}): void {
    this.txEditor.set(state);
  }

  closeTxEditor(): void {
    this.txEditor.set(null);
  }

  openIssueEditor(state: IssueEditorState = {}): void {
    this.issueEditor.set(state);
  }

  closeIssueEditor(): void {
    this.issueEditor.set(null);
  }

  /** 存檔時記住用過的圖示，選圖示時排在「最近用過」 */
  rememberIcon(icon: string): void {
    this.recentIcons.update((list) => [icon, ...list.filter((x) => x !== icon)].slice(0, 8));
  }

  markSaved(id: string, date: string, bookId: string): void {
    this.saved.set({ seq: (this.saved()?.seq ?? 0) + 1, id, date, bookId });
  }

  /** actions：提示旁邊的小按鈕（例如「復原」），有按鈕時提示停久一點 */
  notify(message: string, actions: ToastAction[] = []): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastActions.set(actions);
    this.toastTimer = setTimeout(() => this.dismissToast(), actions.length ? 5000 : 2600);
  }

  dismissToast(): void {
    clearTimeout(this.toastTimer);
    this.toast.set('');
    this.toastActions.set([]);
  }
}
