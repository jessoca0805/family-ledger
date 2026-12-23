import { EmojiIcon } from './emoji-icon';
import { Component, computed, ElementRef, inject, input, model, OnDestroy, signal, viewChild } from '@angular/core';

export interface MenuOption<T> {
  value: T;
  label: string;
  /** 選項前面的圖示（OpenMoji），例如帳本圖示 */
  icon?: string;
}

/**
 * 下拉選單：外觀跟日期選擇（app-date-picker）一樣，取代瀏覽器原生 <select>。
 * 點欄位打開清單，選了就關；方向鍵上下移動、Enter 選、Esc 關。
 */
@Component({
  selector: 'app-menu-select',
  imports: [EmojiIcon],
  host: {
    class: 'date-picker menu-select',
    '(document:pointerdown)': 'onOutside($event)',
    '(window:resize)': 'place()',
  },
  template: `
    <button #field type="button" class="date-picker__field" [class.is-open]="open()" [class.is-empty]="!selected()"
      aria-haspopup="listbox" [attr.aria-expanded]="open()" [attr.aria-label]="label() + '：' + (selected()?.label ?? '未選擇')"
      (click)="toggle()" (keydown)="fieldKey($event)">
      @if (selected()?.icon; as ic) {
        <span class="date-picker__icon" aria-hidden="true"><app-emoji [icon]="ic" /></span>
      } @else if (icon()) {
        <span class="date-picker__icon" aria-hidden="true">{{ icon() }}</span>
      }
      <span class="date-picker__text">{{ selected()?.label ?? placeholder() }}</span>
      <span class="date-picker__caret" aria-hidden="true">▾</span>
    </button>

    <div #pop popover="manual" class="date-picker__pop menu-select__pop" role="listbox" [attr.aria-label]="label()"
      (keydown)="listKey($event)">
      @if (open()) {
        @for (o of options(); track o.value; let i = $index) {
          <button type="button" role="option" class="menu-select__opt" [class.on]="o.value === value()"
            [attr.aria-selected]="o.value === value()" [attr.tabindex]="i === active() ? 0 : -1"
            (click)="pick(o.value)">
            <span class="menu-select__label">@if (o.icon) {<app-emoji [icon]="o.icon" />}{{ o.label }}</span><span aria-hidden="true">{{ o.value === value() ? '✓' : '' }}</span>
          </button>
        }
      }
    </div>
  `,
})
export class MenuSelect<T = string> implements OnDestroy {
  readonly value = model.required<T>();
  readonly options = input.required<MenuOption<T>[]>();
  /** 給螢幕報讀，例如「提前提醒」 */
  readonly label = input('');
  /** 欄位左邊的小圖示，例如 🔔（選項自己有圖示時用選項的） */
  readonly icon = input('');
  /** 還沒選時欄位顯示的字 */
  readonly placeholder = input('請選擇');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly field = viewChild.required<ElementRef<HTMLElement>>('field');
  private readonly pop = viewChild.required<ElementRef<HTMLElement>>('pop');
  private readonly onScroll = () => this.place();

  protected readonly open = signal(false);
  /** 鍵盤目前停在第幾個選項 */
  protected readonly active = signal(0);
  protected readonly selected = computed(() => this.options().find((o) => o.value === this.value()));

  protected toggle(): void {
    if (this.open()) return this.close();
    this.active.set(Math.max(0, this.options().findIndex((o) => o.value === this.value())));
    this.open.set(true);
    this.pop().nativeElement.showPopover?.();
    this.place();
    document.addEventListener('scroll', this.onScroll, true);
    // 等清單畫出來，焦點放在目前選的那一個
    requestAnimationFrame(() => this.focusActive());
  }

  protected close(refocus = false): void {
    if (!this.open()) return;
    this.open.set(false);
    const pop = this.pop().nativeElement;
    if (pop.matches(':popover-open')) pop.hidePopover();
    document.removeEventListener('scroll', this.onScroll, true);
    if (refocus) this.field().nativeElement.focus();
  }

  protected pick(v: T): void {
    this.value.set(v);
    this.close(true);
  }

  /** 清單放在欄位正下方；下面空間不夠就放上面，都不超出畫面 */
  protected place(): void {
    if (!this.open()) return;
    const pop = this.pop().nativeElement;
    const f = this.field().nativeElement.getBoundingClientRect();
    const gap = 6;
    const width = Math.max(f.width, 160);
    const left = Math.min(Math.max(8, f.left), window.innerWidth - 8 - width);
    const below = f.bottom + gap;
    const top = below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, f.top - gap - pop.offsetHeight) : below;
    Object.assign(pop.style, { top: `${top}px`, left: `${left}px`, width: `${width}px` });
  }

  protected fieldKey(e: KeyboardEvent): void {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !this.open()) {
      e.preventDefault();
      this.toggle();
    }
  }

  protected listKey(e: KeyboardEvent): void {
    const n = this.options().length;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key as 'ArrowDown' | 'ArrowUp'];
    if (step) {
      e.preventDefault();
      this.active.update((i) => (i + step + n) % n);
      this.focusActive();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      this.active.set(e.key === 'Home' ? 0 : n - 1);
      this.focusActive();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      // Esc 只關清單，不要連外面的對話框一起關
      if (e.key === 'Escape') e.stopPropagation();
      this.close(e.key === 'Escape');
    }
  }

  private focusActive(): void {
    this.pop().nativeElement.querySelectorAll<HTMLElement>('[role=option]')[this.active()]?.focus();
  }

  protected onOutside(e: Event): void {
    if (this.open() && !this.host.contains(e.target as Node)) this.close();
  }

  ngOnDestroy(): void {
    document.removeEventListener('scroll', this.onScroll, true);
  }
}
