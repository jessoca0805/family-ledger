import { Component, input } from '@angular/core';

export type MascotKind = 'dad' | 'mom' | 'baby' | 'piggy';

/** 森林小屋風角色：熊爸爸、兔媽媽、戴葉子帽的寶寶、存錢小豬（純 SVG）；傳入 photo 則改顯示大頭照 */
@Component({
  selector: 'app-mascot',
  host: { class: 'mascot', '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  template: `
    @if (photo()) {
      <img class="mascot__photo" [src]="photo()" [attr.alt]="label()" />
    } @else {
    <svg viewBox="0 0 100 100" [attr.aria-label]="label()" role="img"
      fill="none" stroke="#5a4532" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      @switch (kind()) {
        @case ('dad') {
          <circle cx="24" cy="28" r="13" fill="#c99a6e" />
          <circle cx="76" cy="28" r="13" fill="#c99a6e" />
          <circle cx="24" cy="28" r="6" fill="#f8dcc2" stroke="none" />
          <circle cx="76" cy="28" r="6" fill="#f8dcc2" stroke="none" />
          <circle cx="50" cy="56" r="35" fill="#dcb187" />
          <ellipse cx="50" cy="68" rx="14" ry="10" fill="#f7e6d2" />
          <ellipse cx="50" cy="63" rx="4.5" ry="3.2" fill="#5a4532" stroke="none" />
          <path d="M45 70 Q50 74 55 70" />
          <circle cx="36" cy="52" r="3.4" fill="#5a4532" stroke="none" />
          <circle cx="64" cy="52" r="3.4" fill="#5a4532" stroke="none" />
          <ellipse cx="25" cy="64" rx="6" ry="3.6" fill="#f6a6b6" stroke="none" opacity=".75" />
          <ellipse cx="75" cy="64" rx="6" ry="3.6" fill="#f6a6b6" stroke="none" opacity=".75" />
        }
        @case ('mom') {
          <ellipse cx="36" cy="25" rx="9" ry="21" fill="#fffaf5" transform="rotate(-10 36 25)" />
          <ellipse cx="64" cy="25" rx="9" ry="21" fill="#fffaf5" transform="rotate(10 64 25)" />
          <ellipse cx="36" cy="27" rx="3.6" ry="13" fill="#f8bccb" stroke="none" transform="rotate(-10 36 27)" />
          <ellipse cx="64" cy="27" rx="3.6" ry="13" fill="#f8bccb" stroke="none" transform="rotate(10 64 27)" />
          <circle cx="50" cy="61" r="32" fill="#fffaf5" />
          <path d="M72 36 l-9 -6 v12 z M72 36 l9 -6 v12 z" fill="#f7a8b8" stroke-width="2" />
          <circle cx="72" cy="36" r="2.8" fill="#f08aa0" stroke-width="2" />
          <circle cx="38" cy="58" r="3.4" fill="#5a4532" stroke="none" />
          <circle cx="62" cy="58" r="3.4" fill="#5a4532" stroke="none" />
          <path d="M47.5 65 h5 l-2.5 2.6 z" fill="#f08aa0" stroke-width="1.6" />
          <path d="M45 70 q2.5 3 5 0 q2.5 3 5 0" stroke-width="2.2" />
          <ellipse cx="28" cy="68" rx="6" ry="3.6" fill="#f6a6b6" stroke="none" opacity=".75" />
          <ellipse cx="72" cy="68" rx="6" ry="3.6" fill="#f6a6b6" stroke="none" opacity=".75" />
        }
        @case ('baby') {
          <circle cx="15" cy="58" r="7" fill="#ffe3cc" />
          <circle cx="85" cy="58" r="7" fill="#ffe3cc" />
          <circle cx="50" cy="56" r="35" fill="#ffe8d4" />
          <!-- 森林小葉子帽 -->
          <path d="M28 34 q22 -28 44 0 q-22 -8 -44 0 z" fill="#9cc17f" />
          <path d="M50 22 q-9 -9 1 -13 q9 1 1 9" />
          <path d="M33 54 q5 -5 10 0" />
          <path d="M57 54 q5 -5 10 0" />
          <circle cx="50" cy="69" r="7" fill="#bfe3f5" />
          <circle cx="50" cy="69" r="2.4" fill="#fff" stroke="none" />
          <ellipse cx="27" cy="64" rx="6.5" ry="4" fill="#f6a6b6" stroke="none" opacity=".8" />
          <ellipse cx="73" cy="64" rx="6.5" ry="4" fill="#f6a6b6" stroke="none" opacity=".8" />
        }
        @case ('piggy') {
          <path d="M28 30 l-4 -14 l14 8" fill="#f8bccb" />
          <path d="M72 30 l4 -14 l-14 8" fill="#f8bccb" />
          <ellipse cx="50" cy="56" rx="38" ry="33" fill="#fcd3dc" />
          <rect x="42" y="22" width="16" height="4" rx="2" fill="#5a4532" stroke="none" />
          <ellipse cx="50" cy="63" rx="13" ry="9" fill="#f8b2c2" />
          <circle cx="45" cy="63" r="2.2" fill="#5a4532" stroke="none" />
          <circle cx="55" cy="63" r="2.2" fill="#5a4532" stroke="none" />
          <circle cx="34" cy="50" r="3.2" fill="#5a4532" stroke="none" />
          <circle cx="66" cy="50" r="3.2" fill="#5a4532" stroke="none" />
          <ellipse cx="25" cy="62" rx="5.5" ry="3.4" fill="#f58ea6" stroke="none" opacity=".7" />
          <ellipse cx="75" cy="62" rx="5.5" ry="3.4" fill="#f58ea6" stroke="none" opacity=".7" />
        }
      }
    </svg>
    }
  `,
})
export class Mascot {
  readonly kind = input<MascotKind>('baby');
  readonly size = input(56);
  readonly label = input('');
  /** 有照片時顯示圓形大頭照，取代插畫 */
  readonly photo = input('');
}
