import { Pipe, PipeTransform } from '@angular/core';

const fmt = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });

/** 新台幣金額：12345 → $12,345；signed 時加上 +／− */
@Pipe({ name: 'twd' })
export class TwdPipe implements PipeTransform {
  transform(value: number | null | undefined, signed = false): string {
    const n = Math.round(value ?? 0);
    const body = `$${fmt.format(Math.abs(n))}`;
    if (n < 0) return `−${body}`;
    return signed && n > 0 ? `+${body}` : body;
  }
}
