import { Component, computed, ElementRef, input, OnDestroy, OnInit, output, signal, viewChild } from '@angular/core';
import { Modal } from './modal';
import { cropSquareThumbnail } from '../../core/utils/image';

/** 裁切框在原圖上的位置（原圖像素） */
interface Box {
  x: number;
  y: number;
  side: number;
}

type Corner = 'nw' | 'ne' | 'sw' | 'se';
type Drag =
  | { kind: 'move'; px: number; py: number; start: Box }
  | { kind: 'resize'; corner: Corner; fx: number; fy: number }
  | { kind: 'pinch'; dist: number; start: Box };

const CORNERS: { id: Corner; label: string }[] = [
  { id: 'nw', label: '左上角' },
  { id: 'ne', label: '右上角' },
  { id: 'sw', label: '左下角' },
  { id: 'se', label: '右下角' },
];
const PREVIEW = 72;

/**
 * 像 LINE 一樣裁大頭照：整張照片攤開，上面有一個九宮格裁切框，
 * 拖框內移動位置、拉四個角縮放大小（也可以雙指或滾輪縮放）。
 */
@Component({
  selector: 'app-photo-cropper',
  imports: [Modal],
  template: `
    <app-modal [title]="title()" (closed)="cancelled.emit()">
      <div class="form cropper">
        <div class="cropper__stage">
          <div #wrap class="cropper__wrap" (wheel)="wheel($event)">
            @if (url(); as u) {
              <img class="cropper__img" [src]="u" alt="要裁切的照片" draggable="false" (load)="loaded($event)" />
            }
            @if (size() && box(); as b) {
              <div class="cropper__box" tabindex="0" role="application"
                aria-label="裁切框：拖曳移動，拉四個角縮放；方向鍵移動，加減號縮放，Enter 確定"
                [style.left.%]="pct(b.x, 'w')" [style.top.%]="pct(b.y, 'h')"
                [style.width.%]="pct(b.side, 'w')" [style.height.%]="pct(b.side, 'h')"
                (pointerdown)="downMove($event)" (pointermove)="drag($event)" (pointerup)="up($event)" (pointercancel)="up($event)"
                (keydown)="key($event)">
                <span class="cropper__grid" aria-hidden="true"></span>
                @for (c of corners; track c.id) {
                  <span class="cropper__handle" [class]="'cropper__handle cropper__handle--' + c.id" [attr.data-corner]="c.id"
                    [attr.aria-label]="'拉' + c.label + '縮放'"
                    (pointerdown)="downResize($event, c.id)" (pointermove)="drag($event)" (pointerup)="up($event)" (pointercancel)="up($event)"></span>
                }
              </div>
            }
          </div>
        </div>

        @if (size() && box(); as b) {
          <div class="cropper__preview">
            <span class="cropper__preview-pic" aria-hidden="true">
              <img [src]="url()" alt="" [style.width.px]="prev().w" [style.height.px]="prev().h"
                [style.left.px]="prev().x" [style.top.px]="prev().y" />
            </span>
            <span class="hint">預覽：大頭照會長這樣</span>
          </div>
        }
        <p class="hint">拖曳框框移動位置，拉四個角放大縮小；手機也可以用兩指縮放。</p>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost btn--small" [disabled]="!size()" (click)="reset()">重設</button>
          <span class="spacer"></span>
          <button type="button" class="btn btn--ghost" (click)="cancelled.emit()">取消</button>
          <button type="button" class="btn btn--primary" [disabled]="!size() || busy()" (click)="confirm()">使用這個範圍</button>
        </div>
      </div>
    </app-modal>
  `,
})
export class PhotoCropper implements OnInit, OnDestroy {
  readonly file = input.required<File>();
  readonly title = input('選擇大頭照範圍');
  readonly cropped = output<string>();
  readonly cancelled = output<void>();
  readonly failed = output<void>();

  protected readonly corners = CORNERS;
  protected readonly url = signal('');
  protected readonly size = signal<{ w: number; h: number } | null>(null);
  protected readonly box = signal<Box | null>(null);
  protected readonly busy = signal(false);
  private readonly wrap = viewChild.required<ElementRef<HTMLElement>>('wrap');

  /** 預覽小圓圖裡照片的位置 */
  protected readonly prev = computed(() => {
    const s = this.size();
    const b = this.box();
    if (!s || !b) return { w: 0, h: 0, x: 0, y: 0 };
    const k = PREVIEW / b.side;
    return { w: s.w * k, h: s.h * k, x: -b.x * k, y: -b.y * k };
  });

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private dragState: Drag | null = null;

  ngOnInit(): void {
    this.url.set(URL.createObjectURL(this.file()));
  }

  ngOnDestroy(): void {
    if (this.url()) URL.revokeObjectURL(this.url());
  }

  protected loaded(e: Event): void {
    const img = e.target as HTMLImageElement;
    if (!img.naturalWidth || !img.naturalHeight) {
      this.failed.emit();
      return;
    }
    this.size.set({ w: img.naturalWidth, h: img.naturalHeight });
    this.reset();
    setTimeout(() => this.wrap().nativeElement.querySelector<HTMLElement>('.cropper__box')?.focus());
  }

  /** 一開始：置中、短邊的 80% */
  protected reset(): void {
    const s = this.size();
    if (!s) return;
    const side = Math.min(s.w, s.h) * 0.8;
    this.box.set({ x: (s.w - side) / 2, y: (s.h - side) / 2, side });
  }

  protected pct(v: number, dim: 'w' | 'h'): number {
    const s = this.size();
    return s ? (v / s[dim]) * 100 : 0;
  }

  private minSide(): number {
    const s = this.size()!;
    return Math.max(32, Math.min(s.w, s.h) * 0.15);
  }

  /** 螢幕像素 → 原圖像素 */
  private scale(): number {
    const s = this.size()!;
    return s.w / (this.wrap().nativeElement.clientWidth || 1);
  }

  /** 指標在原圖上的座標 */
  private toImage(e: PointerEvent): { x: number; y: number } {
    const r = this.wrap().nativeElement.getBoundingClientRect();
    const k = this.scale();
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  }

  /** 放回圖片範圍內 */
  private clamp(b: Box): Box {
    const s = this.size()!;
    const side = Math.min(Math.min(s.w, s.h), Math.max(this.minSide(), b.side));
    return {
      side,
      x: Math.min(s.w - side, Math.max(0, b.x)),
      y: Math.min(s.h - side, Math.max(0, b.y)),
    };
  }

  /** 以中心點為準改變大小 */
  private resizeAround(start: Box, side: number): void {
    const cx = start.x + start.side / 2;
    const cy = start.y + start.side / 2;
    const c = this.clamp({ x: 0, y: 0, side });
    this.box.set(this.clamp({ x: cx - c.side / 2, y: cy - c.side / 2, side: c.side }));
  }

  protected downMove(e: PointerEvent): void {
    if ((e.target as HTMLElement).dataset['corner']) return; // 角落交給縮放
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const b = this.box()!;
    if (this.pointers.size >= 2) {
      this.dragState = { kind: 'pinch', dist: this.distance(), start: b };
    } else {
      this.dragState = { kind: 'move', px: e.clientX, py: e.clientY, start: b };
    }
  }

  protected downResize(e: PointerEvent, corner: Corner): void {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const b = this.box()!;
    // 對角固定不動
    const fx = corner.endsWith('w') ? b.x + b.side : b.x;
    const fy = corner.startsWith('n') ? b.y + b.side : b.y;
    this.dragState = { kind: 'resize', corner, fx, fy };
  }

  protected drag(e: PointerEvent): void {
    const d = this.dragState;
    if (!d || !this.pointers.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = this.size()!;

    if (d.kind === 'move') {
      const k = this.scale();
      this.box.set(this.clamp({ ...d.start, x: d.start.x + (e.clientX - d.px) * k, y: d.start.y + (e.clientY - d.py) * k }));
    } else if (d.kind === 'pinch') {
      const dist = this.distance();
      if (d.dist > 0 && dist > 0) this.resizeAround(d.start, d.start.side * (d.dist / dist));
    } else {
      const p = this.toImage(e);
      const sx = d.corner.endsWith('w') ? -1 : 1;
      const sy = d.corner.startsWith('n') ? -1 : 1;
      const room = Math.min(sx > 0 ? s.w - d.fx : d.fx, sy > 0 ? s.h - d.fy : d.fy);
      const want = Math.max(sx * (p.x - d.fx), sy * (p.y - d.fy));
      const side = Math.min(room, Math.max(this.minSide(), want));
      this.box.set({ side, x: sx > 0 ? d.fx : d.fx - side, y: sy > 0 ? d.fy : d.fy - side });
    }
  }

  protected up(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) {
      this.dragState = null;
    } else if (this.dragState?.kind === 'pinch') {
      // 剩一指：接著拖曳移動
      const [p] = [...this.pointers.values()];
      this.dragState = { kind: 'move', px: p.x, py: p.y, start: this.box()! };
    }
  }

  private distance(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  protected wheel(e: WheelEvent): void {
    const b = this.box();
    if (!b) return;
    e.preventDefault();
    this.resizeAround(b, b.side * Math.exp(e.deltaY / 500));
  }

  protected key(e: KeyboardEvent): void {
    const b = this.box();
    if (!b) return;
    const step = 10 * this.scale();
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      this.box.set(this.clamp({ ...b, x: b.x + dx, y: b.y + dy }));
    } else if (e.key === '+' || e.key === '=') {
      this.resizeAround(b, b.side * 1.1);
    } else if (e.key === '-') {
      this.resizeAround(b, b.side / 1.1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      this.confirm();
    }
  }

  protected async confirm(): Promise<void> {
    const s = this.size();
    const b = this.box();
    if (!s || !b || this.busy()) return;
    this.busy.set(true);
    try {
      const crop = { cx: (b.x + b.side / 2) / s.w, cy: (b.y + b.side / 2) / s.h, zoom: Math.min(s.w, s.h) / b.side };
      this.cropped.emit(await cropSquareThumbnail(this.file(), crop));
    } catch {
      this.failed.emit();
    } finally {
      this.busy.set(false);
    }
  }
}
