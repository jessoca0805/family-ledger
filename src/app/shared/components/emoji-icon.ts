import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { openmojiSrc } from '../../core/data/icons';

/** 帳本、分類、補助類型的圖示：清單裡有的畫 OpenMoji，沒有的照樣顯示 emoji 文字 */
@Component({
  selector: 'app-emoji',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'emoji-icon', 'aria-hidden': 'true' },
  template: `
    @if (src(); as s) {
      <img [src]="s" alt="" draggable="false" />
    } @else {
      {{ icon() }}
    }
  `,
})
export class EmojiIcon {
  readonly icon = input.required<string>();
  protected readonly src = computed(() => openmojiSrc(this.icon()));
}
