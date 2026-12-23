import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-modal',
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="modal-backdrop" (click)="closed.emit()"></div>
    <section class="modal card" [class.modal--fixed]="fixed() || large()" [class.modal--wide]="wide()" [class.modal--large]="large()"
      role="dialog" aria-modal="true" [attr.aria-label]="title()">
      <header class="modal__head">
        <h2>{{ title() }}</h2>
        <button type="button" class="icon-btn" (click)="closed.emit()" aria-label="關閉">✕</button>
      </header>
      <div class="modal__body"><ng-content /></div>
    </section>
  `,
})
export class Modal {
  readonly title = input('');
  /** 固定高度：內容多了在裡面捲動，視窗不會跟著長高 */
  readonly fixed = input(false);
  /** 寬一點的視窗（內容比較多時用） */
  readonly wide = input(false);
  /** 大視窗（記一筆）：桌機上左右分欄，高度固定，比例接近設計圖 */
  readonly large = input(false);
  readonly closed = output<void>();
}
