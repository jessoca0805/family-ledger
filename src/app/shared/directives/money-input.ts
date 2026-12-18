import { Directive, effect, ElementRef, forwardRef, inject, input, output } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * 注音輸入法開著時，數字鍵會打出注音符號（1→ㄅ、2→ㄉ…），全形輸入會打出０-９。
 * 金額欄位把它們直接當成數字，不用先切換成英文輸入。
 */
const KEY_DIGITS: Record<string, string> = {
  ㄅ: '1', ㄉ: '2', ˇ: '3', ˋ: '4', ㄓ: '5', ˊ: '6', '˙': '7', ㄚ: '8', ㄞ: '9', ㄢ: '0',
};
const toDigits = (text: string): string =>
  text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[ㄅㄉˇˋㄓˊ˙ㄚㄞㄢ]/g, (c) => KEY_DIGITS[c]);

const format = (n: number | null | undefined): string =>
  n || n === 0 ? Number(n).toLocaleString('en-US') : '';

/**
 * 金額輸入框：只能輸入數字，即時加上千分位逗號（13,000）。
 * 兩種用法：
 *   <input appMoney [money]="amount()" (moneyChange)="amount.set($event)" />
 *   <input appMoney name="amount" [(ngModel)]="draft.amount" />
 */
@Directive({
  selector: 'input[appMoney]',
  host: {
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'off',
    '(input)': 'onInput()',
    '(compositionend)': 'onInput()',
    '(blur)': 'onTouched()',
  },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyInput), multi: true }],
})
export class MoneyInput implements ControlValueAccessor {
  readonly money = input<number | null | undefined>(undefined);
  readonly moneyChange = output<number | null>();

  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (v: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    // 外部值變動時（例如開啟編輯表單）同步顯示；與目前輸入相同時不動，避免游標跳走
    effect(() => this.show(this.money()));
  }

  writeValue(v: number | null): void {
    this.show(v);
  }
  registerOnChange(fn: (v: number | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.el.disabled = disabled;
  }

  private show(v: number | null | undefined): void {
    if (v === undefined) return;
    if (this.parse(this.el.value) === (v || null) && this.el.value !== '') return;
    this.el.value = format(v);
  }

  private parse(text: string): number | null {
    const digits = text.replace(/\D/g, '');
    return digits ? Number(digits) : null;
  }

  protected onInput(): void {
    const el = this.el;
    const caret = el.selectionStart ?? el.value.length;
    const raw = toDigits(el.value);
    const digitsBefore = raw.slice(0, caret).replace(/\D/g, '').length;
    const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
    const value = digits ? Number(digits) : null;
    const text = format(value);
    el.value = text;
    let pos = 0;
    for (let seen = 0; pos < text.length && seen < digitsBefore; pos++) if (/\d/.test(text[pos])) seen++;
    if (document.activeElement === el) el.setSelectionRange(pos, pos);
    this.onChange(value);
    this.moneyChange.emit(value);
  }
}
