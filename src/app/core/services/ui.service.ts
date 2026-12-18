import { Injectable, signal } from '@angular/core';
import { Transaction, TransactionDraft } from '../models/ledger';

export interface TxEditorState {
  /** 有值 = 編輯；沒有 = 新增 */
  tx?: Transaction;
  preset?: Partial<TransactionDraft>;
}

/** 跨頁面的 UI 狀態：記帳表單、提示訊息 */
@Injectable({ providedIn: 'root' })
export class UiService {
  readonly txEditor = signal<TxEditorState | null>(null);
  readonly toast = signal<string>('');
  private toastTimer?: ReturnType<typeof setTimeout>;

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
