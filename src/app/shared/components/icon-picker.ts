import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ICON_GROUPS, IconGroup, iconOf, searchIcons } from '../../core/data/icons';
import { UiService } from '../../core/services/ui.service';
import { EmojiIcon } from './emoji-icon';

/**
 * 選圖示（OpenMoji）：搜尋、分類、最近用過。帳本、記帳分類、補助類型共用。
 * 存檔時呼叫 UiService.rememberIcon()，「最近用過」才會記住。
 */
@Component({
  selector: 'app-icon-picker',
  imports: [EmojiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="icon-picker" [class.icon-picker--compact]="compact()">
      <label class="icon-picker__search">
        <span aria-hidden="true">🔍</span>
        <input type="search" placeholder="搜尋圖示，例如：車、寶寶、錢" aria-label="搜尋圖示"
          [value]="query()" (input)="query.set($any($event.target).value)" (keydown.enter)="$event.preventDefault()" />
      </label>
      @if (!query()) {
        <div class="chip-row icon-picker__groups" role="tablist" aria-label="圖示分類">
          <button type="button" class="chip chip--small" role="tab" [class.on]="group() === 'all'"
            [attr.aria-selected]="group() === 'all'" (click)="group.set('all')">全部</button>
          @for (g of groups; track g.id) {
            <button type="button" class="chip chip--small" role="tab" [class.on]="group() === g.id"
              [attr.aria-selected]="group() === g.id" (click)="group.set(g.id)">{{ g.label }}</button>
          }
        </div>
        @if (recent().length) {
          <div class="icon-picker__recent">
            <span class="muted small">最近用過</span>
            @for (ic of recent(); track ic) {
              <button type="button" class="icon-picker__btn icon-picker__btn--small" [class.on]="value() === ic"
                [attr.aria-label]="'最近用過：' + label(ic)" (click)="picked.emit(ic)"><app-emoji [icon]="ic" /></button>
            }
          </div>
        }
      }
      <div class="icon-picker__grid" role="radiogroup" [attr.aria-label]="label_()">
        @for (ic of shown(); track ic.emoji) {
          <button type="button" class="icon-picker__btn" role="radio" [class.on]="value() === ic.emoji"
            [attr.aria-checked]="value() === ic.emoji" [attr.aria-label]="ic.name" [attr.title]="ic.name"
            (click)="picked.emit(ic.emoji)"><app-emoji [icon]="ic.emoji" /></button>
        } @empty {
          <p class="muted small icon-picker__empty">找不到「{{ query() }}」，換個說法試試，例如：車、錢、狗</p>
        }
      </div>
    </div>
  `,
})
export class IconPicker {
  /** 目前選的 emoji */
  readonly value = input.required<string>();
  /** 圖示格子的名稱（給螢幕報讀），例如「帳本圖示」 */
  readonly label_ = input('圖示', { alias: 'label' });
  /** 放在較小的區塊裡（例如記一筆的分類編輯）：格子矮一點 */
  readonly compact = input(false);
  readonly picked = output<string>();

  private readonly ui = inject(UiService);
  protected readonly groups = ICON_GROUPS;
  protected readonly query = signal('');
  protected readonly group = signal<IconGroup | 'all'>('all');
  protected readonly shown = computed(() => searchIcons(this.query(), this.group()));
  /** 最近用過的圖示（這台裝置），最多 8 個 */
  protected readonly recent = computed(() => this.ui.recentIcons().filter((ic) => iconOf(ic)).slice(0, 8));

  protected label(emoji: string): string {
    return iconOf(emoji)?.name ?? emoji;
  }
}
