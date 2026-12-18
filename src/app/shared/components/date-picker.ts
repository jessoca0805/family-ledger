import { Component, computed, ElementRef, inject, input, model, OnDestroy, signal, viewChild } from '@angular/core';
import { shiftMonth, todayStr, weekdayLabel } from '../../core/utils/date';

interface Cell {
  date: string;
  day: number;
  inMonth: boolean;
}

/**
 * 日期選擇：取代瀏覽器原生 <input type="date">。
 * 點欄位在上方浮出小月曆（popover 頂層，不會擠動下面內容、也不會被對話框裁切），選完自動收起。值為 YYYY-MM-DD（optional 時可為空字串）。
 *   <app-date-picker [(value)]="date" />
 * mode="month" 時改選月份，值為 YYYY-MM：
 *   <app-date-picker mode="month" [(value)]="month" />
 */
@Component({
  selector: 'app-date-picker',
  host: {
    class: 'date-picker',
    '(document:pointerdown)': 'onOutside($event)',
    '(keydown.escape)': 'close()',
    '(window:resize)': 'place()',
  },
  template: `
    <button type="button" class="date-picker__field" [class.is-open]="open()" [class.is-empty]="!value()"
      [attr.aria-label]="label() + '：' + (value() ? display() : '未選擇')" [attr.aria-expanded]="open()"
      (click)="toggle()">
      <span class="date-picker__icon" aria-hidden="true">📅</span>
      <span class="date-picker__text">{{ value() ? display() : placeholder() }}</span>
      <span class="date-picker__caret" aria-hidden="true">▾</span>
    </button>

    <div #pop popover="manual" class="date-picker__pop" role="dialog" [attr.aria-label]="'選擇' + label()">
      @if (open()) {
        @if (mode() === 'month') {
          <div class="date-picker__head">
            <button type="button" class="icon-btn" (click)="view.set(shift(view(), -12))" aria-label="上一年">‹</button>
            <b>{{ view().slice(0, 4) }} 年</b>
            <button type="button" class="icon-btn" (click)="view.set(shift(view(), 12))" aria-label="下一年">›</button>
          </div>
          <div class="date-picker__months">
            @for (m of months(); track m.value) {
              <button type="button" class="date-picker__day" [class.today]="m.value === thisMonth" [class.on]="m.value === value()"
                [attr.aria-pressed]="m.value === value()" (click)="pick(m.value)">{{ m.label }}</button>
            }
          </div>
          <div class="date-picker__foot">
            <button type="button" class="chip chip--small" (click)="pick(thisMonth)">這個月</button>
          </div>
        } @else {
        <div class="date-picker__head">
          <button type="button" class="icon-btn" (click)="view.set(shift(view(), -1))" aria-label="上個月">‹</button>
          <b>{{ viewLabel() }}</b>
          <button type="button" class="icon-btn" (click)="view.set(shift(view(), 1))" aria-label="下個月">›</button>
        </div>
        <div class="date-picker__grid" role="grid">
          @for (w of weekdays; track w) { <span class="date-picker__wd" [class.weekend]="w === '日' || w === '六'">{{ w }}</span> }
          @for (c of cells(); track c.date) {
            <button type="button" class="date-picker__day" [class.out]="!c.inMonth" [class.today]="c.date === today"
              [class.on]="c.date === value()" [attr.aria-pressed]="c.date === value()" (click)="pick(c.date)">{{ c.day }}</button>
          }
        </div>
        <div class="date-picker__foot">
          <button type="button" class="chip chip--small" (click)="pick(today)">今天</button>
          @if (optional() && value()) {
            <button type="button" class="chip chip--small" (click)="pick('')">清除</button>
          }
        </div>
        }
      }
    </div>
  `,
})
export class DatePicker implements OnDestroy {
  readonly value = model<string>('');
  readonly label = input('日期');
  readonly placeholder = input('選擇日期');
  readonly optional = input(false);
  /** date：選日期 YYYY-MM-DD；month：選月份 YYYY-MM */
  readonly mode = input<'date' | 'month'>('date');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly pop = viewChild.required<ElementRef<HTMLElement>>('pop');
  /** 捲動時讓月曆跟著欄位移動 */
  private readonly onScroll = () => this.place();
  /** 為了讓月曆露出而暫時加的底部空白 */
  private padded: { el: HTMLElement; value: string } | null = null;

  protected readonly open = signal(false);
  /** 月曆目前顯示的月份 YYYY-MM */
  protected readonly view = signal(todayStr().slice(0, 7));
  protected readonly today = todayStr();
  protected readonly thisMonth = todayStr().slice(0, 7);
  protected readonly months = computed(() =>
    Array.from({ length: 12 }, (_, i) => ({
      value: `${this.view().slice(0, 4)}-${String(i + 1).padStart(2, '0')}`,
      label: `${i + 1} 月`,
    })),
  );
  protected readonly weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  protected readonly shift = shiftMonth;

  protected readonly display = computed(() => {
    const v = this.value();
    if (this.mode() === 'month') return `${v.slice(0, 4)} 年 ${Number(v.slice(5, 7))} 月`;
    return `${v.replaceAll('-', '/')}（${weekdayLabel(v)}）`;
  });

  protected readonly viewLabel = computed(() => {
    const [y, m] = this.view().split('-').map(Number);
    return `${y} 年 ${m} 月`;
  });

  protected readonly cells = computed<Cell[]>(() => {
    const [y, m] = this.view().split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const start = new Date(y, m - 1, 1 - first.getDay());
    const weeks = Math.ceil((first.getDay() + new Date(y, m, 0).getDate()) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { date, day: d.getDate(), inMonth: d.getMonth() === m - 1 };
    });
  });

  protected toggle(): void {
    if (this.open()) return this.close();
    this.view.set((this.value() || this.today).slice(0, 7));
    this.open.set(true);
    const pop = this.pop().nativeElement;
    pop.showPopover?.();
    this.place();
    // 等月曆內容畫出來再量高度、決定放在欄位下方或上方
    requestAnimationFrame(() => this.place(true));
    document.addEventListener('scroll', this.onScroll, true);
  }

  protected close(): void {
    if (!this.open()) return;
    this.open.set(false);
    const pop = this.pop().nativeElement;
    if (pop.matches(':popover-open')) pop.hidePopover();
    if (this.padded) {
      this.padded.el.style.paddingBottom = this.padded.value;
      this.padded = null;
    }
    document.removeEventListener('scroll', this.onScroll, true);
  }

  /**
   * 月曆一律放在欄位正下方，而且不超出所在的對話框（沒有對話框時不超出畫面）。
   * 剛打開時若下方空間不夠，先把對話框／頁面往上捲；捲不夠就暫時在底部加空白（關閉時還原）。
   */
  protected place(reveal = false, tries = 0): void {
    if (!this.open()) return;
    const pop = this.pop().nativeElement;
    const field = this.host.querySelector('.date-picker__field')!.getBoundingClientRect();
    const modal = this.host.closest<HTMLElement>('.modal');
    const box = modal?.getBoundingClientRect();
    const gap = 6;
    const minX = box ? box.left + 10 : 8;
    const maxX = box ? box.right - 10 : window.innerWidth - 8;
    const bottomLimit = Math.min(window.innerHeight - 8, box ? box.bottom - 10 : Infinity);
    const width = Math.min(Math.max(field.width, 280), 336, maxX - minX);
    const below = field.bottom + gap;
    const overflow = below + pop.offsetHeight - bottomLimit;

    if (reveal && overflow > 1 && tries < 6) {
      const parent = modal ?? (document.scrollingElement as HTMLElement | null);
      if (parent) {
        const room = parent.scrollHeight - parent.clientHeight - parent.scrollTop;
        if (room < overflow) {
          this.padded ??= { el: parent, value: parent.style.paddingBottom };
          const cur = parseFloat(getComputedStyle(parent).paddingBottom) || 0;
          parent.style.paddingBottom = `${cur + overflow - room + 4}px`;
        }
        parent.scrollBy({ top: overflow });
      }
      requestAnimationFrame(() => this.place(true, tries + 1));
    }
    const left = Math.min(Math.max(minX, field.left), maxX - width);
    Object.assign(pop.style, { top: `${below}px`, left: `${left}px`, width: `${width}px` });
  }

  protected pick(date: string): void {
    this.value.set(date);
    this.close();
  }

  protected onOutside(e: Event): void {
    if (this.open() && !this.host.contains(e.target as Node)) this.close();
  }

  ngOnDestroy(): void {
    document.removeEventListener('scroll', this.onScroll, true);
  }
}
