import { Component, computed, effect, ElementRef, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DatePicker } from '../../shared/components/date-picker';
import { FormsModule } from '@angular/forms';
import { Modal } from '../../shared/components/modal';
import { MoneyInput } from '../../shared/directives/money-input';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService, TxEditorState } from '../../core/services/ui.service';
import { BABY_GROUP, BigCategory, categoryById, isBigOnly, RECURRING } from '../../core/data/categories';
import { RemindEvery, TxReminder, TxType } from '../../core/models/ledger';
import { BeneficiaryId, PayerId } from '../../core/models/family';
import { todayStr } from '../../core/utils/date';
import { EmojiIcon } from '../../shared/components/emoji-icon';
import { IconPicker } from '../../shared/components/icon-picker';
import { MenuOption, MenuSelect } from '../../shared/components/menu-select';

/** 新增／修改大類或細項的小視窗 */
interface CatEditor {
  mode: 'addBig' | 'editBig' | 'addSub' | 'editSub';
  /** 修改中的大類 id 或細項 id */
  id: string;
  name: string;
  icon: string;
  /** 細項放在哪個大類（大類名稱） */
  group: string;
}

/** 拖拉中的大類或細項 */
interface Drag {
  kind: 'big' | 'sub';
  id: string;
  name: string;
}

const LEADS: MenuOption<number>[] = [
  { value: 0, label: '當天' },
  { value: 1, label: '前 1 天' },
  { value: 3, label: '前 3 天' },
  { value: 7, label: '前 7 天' },
];
const REPEATS: { id: RemindEvery; label: string }[] = [
  { id: 'month', label: '每個月' },
  { id: 'year', label: '每年' },
  { id: 'once', label: '只有下一次' },
];
const WD = '日一二三四五六';
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** 下一期：每年 → 加一年，其他 → 加一個月 */
const nextDue = (date: string, every: RemindEvery): string => {
  const d = new Date(date + 'T00:00:00');
  if (every === 'year') d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return iso(d);
};
const md = (date: string) => {
  const d = new Date(date + 'T00:00:00');
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

@Component({
  selector: 'app-transaction-form',
  imports: [EmojiIcon, IconPicker, Modal, FormsModule, MoneyInput, DatePicker, NgTemplateOutlet, MenuSelect],
  template: `
    <app-modal [title]="state().tx ? '編輯這筆帳' : '記一筆'" [large]="true" (closed)="closed.emit()">
      <form class="form txf" (ngSubmit)="save()">
        <div class="txf__tabs" role="tablist" aria-label="支出或收入">
          <button type="button" role="tab" class="txf__tab txf__tab--expense" [class.on]="type() === 'expense'"
            [attr.aria-selected]="type() === 'expense'" (click)="setType('expense')">支出</button>
          <button type="button" role="tab" class="txf__tab txf__tab--income" [class.on]="type() === 'income'"
            [attr.aria-selected]="type() === 'income'" (click)="setType('income')">收入</button>
        </div>

        <div class="txf__grid">
          <div class="txf__amt">
          <label class="field field--amount">
            <span>金額</span>
            <div class="amount-input" [class.amount-input--income]="type() === 'income'">
              <b>$</b>
              <input appMoney name="amount" required
                [ngModel]="amount()" (ngModelChange)="amount.set($event)" placeholder="0" autofocus />
            </div>
          </label>
          </div>

          <div class="txf__cat">
            <div class="txf__cat-head">
              <span>分類</span>
              <span class="txf__picked" [title]="picked()">已選：@if (pickedIcon()) {<app-emoji [icon]="pickedIcon()" />}<span>{{ picked() }}</span></span>
              <span class="spacer"></span>
              <button type="button" class="btn btn--small" [class.btn--ghost]="!managing()" [class.btn--primary]="managing()"
                [attr.aria-pressed]="managing()" (click)="toggleManage()">{{ managing() ? '✓ 完成' : '⚙️ 管理分類' }}</button>
            </div>
            <div class="cat-panel">
              <div class="cat-panel__bigs" role="list" aria-label="大類">
                @if (managing()) {
                  <small class="cat-panel__head" [class.income]="type() === 'income'">{{ typeLabel() }}</small>
                }
                @for (b of bigs(); track b.id) {
                  <div class="cat-big" role="listitem" [attr.draggable]="managing()"
                    [class.is-over]="isOver('big', b.id)" [class.is-dragging]="drag()?.id === b.id"
                    (dragstart)="dragStart($event, 'big', b.id, b.name)" (dragover)="dragOver($event, 'big', b.id)"
                    (drop)="drop($event, 'big', b.id)" (dragend)="dragEnd()">
                    @if (managing()) {
                      <button type="button" class="grip" [attr.data-grip]="b.id" [attr.aria-label]="'移動「' + b.name + '」，用方向鍵換位置'"
                        title="拖拉換順序" (keydown)="gripKey($event, 'big', b.id, b.name)"><ng-container [ngTemplateOutlet]="gripSvg" /></button>
                    }
                    <button type="button" class="cat-big__btn" [class.on]="bigId() === b.id" [attr.aria-pressed]="bigId() === b.id"
                      [attr.title]="managing() ? '點兩下修改「' + b.name + '」' : b.name"
                      (click)="clickBig(b)" (dblclick)="managing() && editBig(b)">
                      <app-emoji [icon]="b.icon" /><span class="cat-big__name">{{ b.name }}</span><small>{{ b.items.length }}</small>
                    </button>
                    @if (managing()) {
                      <button type="button" class="x-btn" [attr.aria-label]="'刪除大類 ' + b.name" (click)="removeBig(b)">✕</button>
                    }
                  </div>
                }
                @if (managing()) {
                  <button type="button" class="cat-panel__add" (click)="addBig()">＋ 新增{{ typeLabel() }}大類</button>
                }
              </div>

              <div class="cat-panel__subs">
                @if (big(); as b) {
                  <div class="cat-tiles">
                    <button type="button" class="cat-tile" [class.on]="categoryId() === b.categoryId"
                      [attr.aria-pressed]="categoryId() === b.categoryId" (click)="pick(b.categoryId)">
                      <app-emoji [icon]="b.icon" /><span>只記{{ b.name }}</span>
                    </button>
                    @for (c of b.items; track c.id) {
                      <div class="cat-tile-wrap" [attr.draggable]="managing()"
                        [class.is-over]="isOver('sub', c.id)" [class.is-dragging]="drag()?.id === c.id"
                        (dragstart)="dragStart($event, 'sub', c.id, c.name)" (dragover)="dragOver($event, 'sub', c.id)"
                        (drop)="drop($event, 'sub', c.id)" (dragend)="dragEnd()">
                        <button type="button" class="cat-tile" [class.on]="categoryId() === c.id" [attr.aria-pressed]="categoryId() === c.id"
                          [attr.title]="managing() ? '點兩下修改「' + c.name + '」' : c.name"
                          (click)="clickSub(c.id)" (dblclick)="managing() && editSub(c.id)">
                          <app-emoji [icon]="c.icon" /><span>{{ c.name }}</span>
                        </button>
                        @if (managing()) {
                          <button type="button" class="grip grip--corner" [attr.data-grip]="c.id" [attr.aria-label]="'移動「' + c.name + '」，用方向鍵換位置'"
                            title="拖拉換位置" (keydown)="gripKey($event, 'sub', c.id, c.name)"><ng-container [ngTemplateOutlet]="gripSvg" /></button>
                          <button type="button" class="x-btn x-btn--corner" [attr.aria-label]="'刪除細項 ' + c.name" (click)="removeSub(c.id)">✕</button>
                        }
                      </div>
                    }
                    <button type="button" class="cat-tile cat-tile--add" (click)="addSub()"><span class="cat-tile__plus" aria-hidden="true">＋</span><span>新增細項</span></button>
                  </div>
                } @else {
                  <p class="hint">還沒有大類，按「⚙️ 管理分類」新增一個。</p>
                }
              </div>
            </div>
          </div>

          <div class="txf__side">
            @if (ledger.books().length > 1) {
              <div class="field txf__book">
                <span class="legend-row"><span>{{ state().tx ? '帳本' : '記在哪本帳本' }}</span>
                  @if (!bookId()) { <small class="hint">必選</small> }</span>
                <app-menu-select label="帳本" placeholder="選一本帳本" [options]="bookOptions()" [(value)]="bookId"
                  [class.menu-select--need]="!bookId()" />
              </div>
            }
            <div class="field">
              <span>日期</span>
              <app-date-picker [value]="date()" (valueChange)="setDate($event)" />
            </div>

            <fieldset class="field">
              <legend>{{ type() === 'expense' ? '誰付的' : '誰收到' }}</legend>
              <div class="chip-row">
                @for (p of settings.payerOptions(); track p.id) {
                  <button type="button" class="chip" [class.on]="payer() === p.id" [attr.aria-pressed]="payer() === p.id" (click)="payer.set(p.id)">{{ p.label }}</button>
                }
              </div>
            </fieldset>

            @if (type() === 'expense') {
              <fieldset class="field">
                <legend>花在誰身上</legend>
                <div class="chip-row">
                  @for (b of settings.beneficiaryOptions(); track b.id) {
                    <button type="button" class="chip" [class.on]="beneficiary() === b.id" [attr.aria-pressed]="beneficiary() === b.id" (click)="beneficiary.set(b.id)">{{ b.label }}</button>
                  }
                </div>
                <small class="hint">「全家」與「寶寶」會列入爸媽的分攤結算</small>
              </fieldset>
            }

            <label class="field">
              <span>備註</span>
              <input type="text" name="note" maxlength="60" placeholder="例如：公司附近便當"
                [ngModel]="note()" (ngModelChange)="note.set($event)" />
            </label>

            @if (type() === 'expense') {
              <div class="remind-box" [class.on]="remind()">
                <label class="remind-box__toggle">
                  <span><b>提醒我下次繳</b><small>{{ remind() ? '每期都要繳的，幫你排好下一次' : '房租、水電、保險這類會自動打開' }}</small></span>
                  <input type="checkbox" role="switch" class="switch" name="remind" [checked]="remind()" (change)="toggleRemind($any($event.target).checked)" />
                </label>
                @if (remind()) {
                  <div class="chip-row" role="group" aria-label="多久繳一次">
                    @for (r of repeats; track r.id) {
                      <button type="button" class="chip chip--small" [class.on]="every() === r.id" [attr.aria-pressed]="every() === r.id" (click)="setEvery(r.id)">{{ r.label }}</button>
                    }
                  </div>
                  <div class="field">
                    <span>下次要繳</span>
                    <app-date-picker label="下次要繳" [(value)]="next" />
                  </div>
                  <div class="field">
                    <span>提前提醒</span>
                    <app-menu-select label="提前提醒" icon="🔔" [options]="leads" [(value)]="lead" />
                  </div>
                  <div class="remind-box__who" role="group" aria-label="LINE 提醒誰">
                    <span class="hint">LINE 提醒</span>
                    @for (w of whoOptions(); track w.id) {
                      <button type="button" class="chip chip--small" [class.on]="who().includes(w.id)" [attr.aria-pressed]="who().includes(w.id)" (click)="toggleWho(w.id)">{{ w.label }}</button>
                    }
                  </div>
                  <p class="remind-box__preview">{{ preview() }}</p>
                  <small class="hint">LINE 通知還沒接上：設定會先跟著這筆帳存起來。</small>
                }
              </div>
            }
          </div>
        </div>

        @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }

        <div class="form-actions txf__actions">
          @if (state().tx) {
            <button type="button" class="btn btn--ghost danger" (click)="remove()">刪除</button>
          }
          <span class="spacer"></span>
          <button type="submit" class="btn btn--primary">儲存</button>
        </div>
      </form>

      @if (editor(); as ed) {
        <div class="sub-dialog" (keydown.escape)="$event.stopPropagation(); editor.set(null)">
          <div class="sub-dialog__backdrop" (click)="editor.set(null)"></div>
          <section class="sub-dialog__card card" role="dialog" aria-modal="true" [attr.aria-label]="editorTitle()">
            <h3>{{ editorTitle() }}</h3>
            <div class="sub-dialog__name">
              <span class="sub-dialog__icon"><app-emoji [icon]="ed.icon" /></span>
              <label class="field">名稱
                <input #edName type="text" maxlength="10" aria-label="名稱" [value]="ed.name"
                  (input)="patchEditor({ name: $any($event.target).value })"
                  (keydown.enter)="enterSave($event)" placeholder="例如：寵物、宵夜" />
              </label>
            </div>
            @if (ed.mode === 'editSub' || ed.mode === 'addSub') {
              <label class="field">放在哪個大類
                <select aria-label="放在哪個大類" [ngModel]="ed.group" (ngModelChange)="patchEditor({ group: $event })">
                  @for (b of bigs(); track b.id) { <option [ngValue]="b.name">{{ b.name }}</option> }
                </select>
              </label>
            }
            <app-icon-picker [value]="ed.icon" [label]="'圖示'" [compact]="true" (picked)="patchEditor({ icon: $event })" />
            <div class="account-edit__actions">
              <span class="spacer"></span>
              <button type="button" class="btn btn--ghost btn--small" (click)="editor.set(null)">取消</button>
              <button type="button" class="btn btn--primary btn--small" (click)="saveEditor()">{{ ed.mode.startsWith('add') ? '加入' : '儲存' }}</button>
            </div>
          </section>
        </div>
      }
    </app-modal>

    <ng-template #gripSvg>
      <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><g fill="currentColor"><circle cx="2" cy="2" r="1.6"/><circle cx="8" cy="2" r="1.6"/><circle cx="2" cy="8" r="1.6"/><circle cx="8" cy="8" r="1.6"/><circle cx="2" cy="14" r="1.6"/><circle cx="8" cy="14" r="1.6"/></g></svg>
    </ng-template>
  `,
})
export class TransactionForm implements OnInit {
  readonly state = input.required<TxEditorState>();
  readonly closed = output<void>();

  protected readonly settings = inject(SettingsStore);
  protected readonly ledger = inject(LedgerStore);
  private readonly ui = inject(UiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly type = signal<TxType>('expense');
  protected readonly amount = signal<number | null>(null);
  protected readonly date = signal(todayStr());
  /** 選的細項 id，或「只記大類」的分類 id；空字串 = 還沒選 */
  protected readonly categoryId = signal('');
  /** 左邊選中的大類（右邊顯示它的細項） */
  protected readonly bigId = signal('');
  protected readonly payer = signal<PayerId>('shared');
  protected readonly beneficiary = signal<BeneficiaryId>('family');
  protected readonly note = signal('');
  protected readonly error = signal('');
  protected readonly bookId = signal('');

  /** 管理模式：可新增、修改、刪除、拖拉換順序 */
  protected readonly managing = signal(false);
  protected readonly editor = signal<CatEditor | null>(null);
  protected readonly drag = signal<Drag | null>(null);
  protected readonly over = signal('');

  // 提醒我下次繳
  protected readonly remind = signal(false);
  /** 使用者自己開關過：之後換分類就不自動開關 */
  private touched = false;
  protected readonly every = signal<RemindEvery>('month');
  protected readonly next = signal(nextDue(todayStr(), 'month'));
  protected readonly lead = signal(3);
  protected readonly who = signal<('dad' | 'mom')[]>(['dad', 'mom']);
  protected readonly repeats = REPEATS;
  protected readonly leads = LEADS;

  protected readonly bookOptions = computed<MenuOption<string>[]>(() =>
    this.ledger.books().map((b) => ({ value: b.id, label: b.name, icon: b.icon })),
  );

  protected readonly bigs = computed(() => this.ledger.groupsFor(this.type()));
  protected readonly big = computed<BigCategory | undefined>(
    () => this.bigs().find((b) => b.id === this.bigId()) ?? this.bigs()[0],
  );
  protected readonly typeLabel = computed(() => (this.type() === 'expense' ? '支出' : '收入'));

  /** 選到的細項（只記大類時是 undefined） */
  private readonly sub = computed(() => {
    const id = this.categoryId();
    return id && !isBigOnly(id) ? categoryById(id) : undefined;
  });
  protected readonly picked = computed(() => {
    const id = this.categoryId();
    if (!id) return '還沒選';
    const c = categoryById(id);
    return isBigOnly(id) ? `${c.name}（不細分）` : `${c.group} › ${c.name}`;
  });
  protected readonly pickedIcon = computed(() => (this.categoryId() ? categoryById(this.categoryId()).icon : ''));

  protected readonly whoOptions = computed(() =>
    this.settings.payerOptions().filter((p): p is { id: 'dad' | 'mom'; label: string } => p.id !== 'shared'),
  );
  protected readonly preview = computed(() => {
    const who = this.whoOptions().filter((w) => this.who().includes(w.id));
    if (!who.length) return '至少選一個人，才會傳 LINE。';
    const d = new Date(this.next() + 'T00:00:00');
    d.setDate(d.getDate() - this.lead());
    const title = this.note().trim() || this.sub()?.name || (this.categoryId() ? categoryById(this.categoryId()).name : '這筆帳');
    const amount = Number(this.amount()) || 0;
    const every = REPEATS.find((r) => r.id === this.every())!.label;
    return `${md(iso(d))} 早上 9 點，用 LINE 提醒${who.map((w) => w.label).join('和')}：「${title}」$${amount.toLocaleString('en-US')}，${md(this.next())}（週${WD[new Date(this.next() + 'T00:00:00').getDay()]}）要繳（${every}）。`;
  });

  private readonly edName = viewChild<ElementRef<HTMLInputElement>>('edName');

  constructor() {
    // 打開新增／修改的小視窗時，游標放在名稱
    effect(() => this.edName()?.nativeElement.focus());
  }

  protected readonly editorTitle = computed(() => {
    const ed = this.editor();
    if (!ed) return '';
    return { addBig: `新增${this.typeLabel()}大類`, editBig: '修改大類', addSub: '新增細項', editSub: '修改細項' }[ed.mode];
  });

  ngOnInit(): void {
    const { tx, preset } = this.state();
    const src = tx ?? preset ?? {};
    if (src.type) this.type.set(src.type);
    if (src.amount) this.amount.set(src.amount);
    if (src.date) this.date.set(src.date);
    if (src.categoryId) {
      this.categoryId.set(src.categoryId);
      this.bigId.set(this.bigOf(src.categoryId));
    }
    if (src.payer) this.payer.set(src.payer);
    if (src.beneficiary) this.beneficiary.set(src.beneficiary);
    if (src.note) this.note.set(src.note);
    const r = tx?.reminder;
    if (r) {
      this.remind.set(true);
      this.every.set(r.every);
      this.next.set(r.next);
      this.lead.set(r.lead);
      this.who.set(r.who);
    } else {
      this.autoRemind();
    }
    // 修改舊帳：不要因為換分類就自動打開提醒
    if (tx) this.touched = true;
    this.bookId.set(this.initialBook(tx));
  }

  /** 分類屬於哪個大類 */
  private bigOf(categoryId: string): string {
    const c = categoryById(categoryId);
    return this.ledger.groupsFor(c.type).find((b) => b.categoryId === categoryId || b.name === c.group)?.id ?? '';
  }

  /** 編輯：原本的帳本；新增：目前看的帳本 → 上次用的帳本 → 只有一本時就是那本 */
  private initialBook(tx?: { bookId?: string }): string {
    const books = this.ledger.books();
    const valid = (id: string | undefined) => (id && books.some((b) => b.id === id) ? id : '');
    if (tx) return this.ledger.bookIdOf(tx);
    return (
      valid(this.state().preset?.bookId) ||
      valid(this.ui.currentBook() === 'all' ? '' : this.ui.currentBook()) ||
      valid(this.ui.lastBook()) ||
      (books.length === 1 ? books[0].id : '')
    );
  }

  protected setType(t: TxType): void {
    if (this.type() === t) return;
    this.type.set(t);
    this.categoryId.set('');
    this.bigId.set('');
    this.editor.set(null);
  }

  protected setDate(v: string): void {
    this.date.set(v);
    if (this.every() !== 'once') this.next.set(nextDue(v, this.every()));
  }

  // ── 選分類 ─────────────────────────────

  protected pick(id: string): void {
    this.categoryId.set(id);
    this.error.set('');
    if (categoryById(id).group === BABY_GROUP) this.beneficiary.set('baby');
    this.autoRemind();
  }

  /** 點左邊大類：只記大類（管理模式下只切換右邊的細項；點兩下才修改） */
  protected clickBig(b: BigCategory): void {
    this.bigId.set(b.id);
    if (!this.managing()) this.pick(b.categoryId);
  }

  /** 點細項：選它（管理模式下點兩下才修改） */
  protected clickSub(id: string): void {
    this.pick(id);
  }

  /** 房租、水電、保險這類：自動打開提醒（使用者自己開關過就不動） */
  private autoRemind(): void {
    if (this.touched) return;
    const every = RECURRING[this.categoryId()];
    this.remind.set(!!every);
    if (every) {
      this.every.set(every);
      this.next.set(nextDue(this.date(), every));
    }
  }

  protected toggleRemind(on: boolean): void {
    this.touched = true;
    this.remind.set(on);
  }

  protected setEvery(e: RemindEvery): void {
    this.every.set(e);
    if (e !== 'once') this.next.set(nextDue(this.date(), e));
  }

  protected toggleWho(id: 'dad' | 'mom'): void {
    this.who.update((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  // ── 管理分類 ─────────────────────────────

  protected toggleManage(): void {
    this.managing.update((m) => !m);
    this.editor.set(null);
  }

  protected addBig(): void {
    this.editor.set({ mode: 'addBig', id: '', name: '', icon: this.type() === 'income' ? '🪙' : '📦', group: '' });
  }

  protected editBig(b: BigCategory): void {
    this.editor.set({ mode: 'editBig', id: b.id, name: b.name, icon: b.icon, group: '' });
  }

  protected addSub(): void {
    const b = this.big();
    if (!b) return;
    this.editor.set({ mode: 'addSub', id: '', name: '', icon: b.icon, group: b.name });
  }

  protected editSub(id: string): void {
    const c = categoryById(id);
    this.editor.set({ mode: 'editSub', id, name: c.name, icon: c.icon, group: c.group });
  }

  protected patchEditor(patch: Partial<CatEditor>): void {
    this.editor.update((ed) => ed && { ...ed, ...patch });
  }

  /** 中文輸入法選字的 Enter 不算 */
  protected enterSave(e: Event): void {
    e.preventDefault();
    const k = e as KeyboardEvent;
    if (k.isComposing || k.keyCode === 229) return;
    this.saveEditor();
  }

  protected saveEditor(): void {
    const ed = this.editor();
    if (!ed) return;
    const name = ed.name.trim();
    if (!name) return this.ui.notify('先寫名稱');
    this.ui.rememberIcon(ed.icon);
    switch (ed.mode) {
      case 'addBig': {
        const id = this.ledger.addGroup(name, this.type(), ed.icon);
        if (!id) return this.ui.notify('已經有這個大類囉');
        this.bigId.set(id);
        this.ui.notify(`加好「${name}」，可以在右邊新增細項`);
        break;
      }
      case 'editBig':
        if (!this.ledger.editGroup(ed.id, name, ed.icon)) return this.ui.notify('已經有這個大類囉');
        this.ui.notify('改好了');
        break;
      case 'addSub': {
        const cat = this.ledger.addCategory({ name, icon: ed.icon, type: this.type(), group: ed.group });
        this.bigId.set(this.bigOf(cat.id));
        this.pick(cat.id);
        this.ui.notify(`加好「${name}」`);
        break;
      }
      case 'editSub':
        this.ledger.editCategory(ed.id, name, ed.icon, ed.group);
        this.bigId.set(this.bigOf(ed.id));
        this.ui.notify('改好了');
        break;
    }
    this.editor.set(null);
  }

  protected removeBig(b: BigCategory): void {
    const extra = b.items.length ? `底下 ${b.items.length} 個細項會一起刪掉。` : '';
    if (!confirm(`刪除「${b.name}」？${extra}以前記的帳不受影響，還是顯示原本的分類。`)) return;
    if (this.bigOf(this.categoryId()) === b.id) this.categoryId.set('');
    this.ledger.removeGroup(b.id);
    if (this.bigId() === b.id) this.bigId.set('');
    this.ui.notify(`刪掉「${b.name}」了`);
  }

  protected removeSub(id: string): void {
    const c = categoryById(id);
    if (!confirm(`刪除「${c.name}」？以前記的帳不受影響，還是顯示原本的分類。`)) return;
    this.ledger.removeCategory(id);
    if (this.categoryId() === id) this.categoryId.set('');
    this.ui.notify(`刪掉「${c.name}」了`);
  }

  // ── 拖拉換順序 ─────────────────────────────

  private move(kind: Drag['kind'], id: string, target: string | number): number {
    return kind === 'big' ? this.ledger.moveGroup(id, target) : this.ledger.moveCategory(id, target);
  }

  protected isOver(kind: Drag['kind'], id: string): boolean {
    const d = this.drag();
    return !!d && d.kind === kind && d.id !== id && this.over() === id;
  }

  protected dragStart(e: DragEvent, kind: Drag['kind'], id: string, name: string): void {
    if (!this.managing()) return;
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', name);
    }
    this.drag.set({ kind, id, name });
    this.over.set('');
  }

  protected dragOver(e: DragEvent, kind: Drag['kind'], id: string): void {
    if (this.drag()?.kind !== kind) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    this.over.set(id);
  }

  protected drop(e: DragEvent, kind: Drag['kind'], id: string): void {
    const d = this.drag();
    if (d?.kind !== kind) return;
    e.preventDefault();
    const pos = d.id === id ? 0 : this.move(kind, d.id, id);
    if (pos) this.ui.notify(`「${d.name}」換到第 ${pos} 個`);
    this.dragEnd();
  }

  protected dragEnd(): void {
    this.drag.set(null);
    this.over.set('');
  }

  /** 鍵盤：在 ⠿ 上按方向鍵換位置 */
  protected gripKey(e: KeyboardEvent, kind: Drag['kind'], id: string, name: string): void {
    const step = ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 } as Record<string, number>)[e.key];
    if (!step) return;
    e.preventDefault();
    const pos = this.move(kind, id, step);
    if (!pos) return;
    this.ui.notify(`「${name}」換到第 ${pos} 個`);
    // 重畫後焦點回到同一個 ⠿
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-grip="${CSS.escape(id)}"]`)?.focus());
  }

  // ── 儲存 ─────────────────────────────

  protected save(): void {
    const amount = Number(this.amount());
    if (!amount || amount <= 0) return this.error.set('請輸入大於 0 的金額');
    if (!this.categoryId()) return this.error.set('請選擇分類');
    if (!this.date()) return this.error.set('請選擇日期');
    if (!this.bookId()) return this.error.set('請先選一本帳本');
    const expense = this.type() === 'expense';
    const reminder: TxReminder | undefined =
      expense && this.remind()
        ? { every: this.every(), next: this.next(), lead: this.lead(), who: this.who() }
        : undefined;
    const draft = {
      type: this.type(),
      amount,
      date: this.date(),
      categoryId: this.categoryId(),
      payer: this.payer(),
      beneficiary: expense ? this.beneficiary() : ('family' as const),
      note: this.note().trim(),
      bookId: this.bookId(),
      reminder,
    };
    this.ui.lastBook.set(this.bookId());
    const tx = this.state().tx;
    const due = reminder ? `，也排好 ${md(reminder.next)} 的提醒` : '';
    if (tx) {
      this.ledger.update(tx.id, draft);
      this.ui.markSaved(tx.id, draft.date, draft.bookId);
      this.ui.notify(`已更新 ✏️${due}`);
    } else {
      const added = this.ledger.add(draft);
      this.ui.markSaved(added.id, draft.date, draft.bookId);
      const multi = this.ledger.books().length > 1;
      this.ui.notify((multi ? `已記到「${this.ledger.book(draft.bookId).name}」✨` : '記好了！🐻') + due);
    }
    this.closed.emit();
  }

  protected remove(): void {
    const tx = this.state().tx;
    if (!tx || !confirm('確定要刪除這筆帳嗎？')) return;
    this.ledger.remove(tx.id);
    this.ui.notify('已刪除');
    this.closed.emit();
  }
}
