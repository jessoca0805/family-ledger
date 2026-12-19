import { effect, inject, Injectable, signal } from '@angular/core';
import { StorageService } from './storage.service';
import { Transaction, TransactionDraft } from '../models/ledger';

export interface TxEditorState {
  /** 有值 = 編輯；沒有 = 新增 */
  tx?: Transaction;
  preset?: Partial<TransactionDraft>;
}

/** 跨頁面的 UI 狀態：記帳表單、提示訊息 */
@Injectable({ providedIn: 'root' })
export class UiService {
  private readonly storage = inject(StorageService);

  readonly txEditor = signal<TxEditorState | null>(null);
  /** 記帳頁目前看的帳本（'all' = 全部）；只存在這台裝置 */
  readonly currentBook = signal<string>(this.storage.load('ui-current-book', 'all'));
  /** 上次記帳用的帳本，在「全部」記一筆時預先選好 */
  readonly lastBook = signal<string>(this.storage.load('ui-last-book', ''));
  readonly toast = signal<string>('');
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => this.storage.save('ui-current-book', this.currentBook()));
    effect(() => this.storage.save('ui-last-book', this.lastBook()));
  }

  openTxEditor(state: TxEditorState = {}): void {
    this.txEditor.set(state);
  }

  closeTxEditor(): void {
    this.txEditor.set(null);
  }

  notify(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 2600);
  }
}
