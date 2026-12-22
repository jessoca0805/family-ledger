import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { BookEditor } from '../transactions/book-editor';
import { BooksDelete } from './books-delete';
import { LedgerStore } from '../../core/stores/ledger.store';
import { Book } from '../../core/models/ledger';
import { DatePicker } from '../../shared/components/date-picker';
import { FormsModule } from '@angular/forms';
import { DEFAULT_LEDGER_NAME, SettingsStore } from '../../core/stores/settings.store';
import { PhotoCropper } from '../../shared/components/photo-cropper';
import { StorageService } from '../../core/services/storage.service';
import { SyncService } from '../../core/sync/sync.service';
import { UiService } from '../../core/services/ui.service';
import { buildSampleData } from '../../core/data/sample-data';
import { DAYCARE_TYPE_LABEL, DaycareType, FamilySettings } from '../../core/models/family';
import { EmojiIcon } from '../../shared/components/emoji-icon';

type MemberId = 'dad' | 'mom' | 'baby';
type CropTarget = MemberId | 'ledger';
import { BillItem } from '../../core/models/childcare';
import { todayStr } from '../../core/utils/date';
import { Mascot } from '../../shared/components/mascot';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { MoneyInput } from '../../shared/directives/money-input';

@Component({
  selector: 'app-settings-page',
  imports: [EmojiIcon, FormsModule, Mascot, TwdPipe, MoneyInput, DatePicker, BookEditor, BooksDelete, PhotoCropper],
  template: `
    <header class="page-head"><h1>設定</h1></header>

    <section class="card sync-card">
      <header class="card__head">
        <h3>☁️ 爸媽手機自動同步</h3>
        <span class="badge" [class]="'badge sync-badge sync-badge--' + sync.status()">{{ statusLabel() }}</span>
      </header>
      @switch (sync.status()) {
        @case ('local') {
          <p class="muted small">還沒設定雲端，資料只存在這台裝置。要讓爸媽手機自動同步，需要先建立 Firebase 專案，步驟寫在 README 的「爸媽手機自動同步」。</p>
        }
        @case ('signed-out') {
          <p class="small">用 Google 帳號登入後，這支手機會和另一半的手機共用同一本帳，任何一邊記帳，另一邊幾秒內就會出現。</p>
          <p class="hint">登入後會改用雲端上的帳本；這支手機原本的資料會先自動另存一份備份。</p>
          <div class="toolbar"><button type="button" class="btn btn--primary" (click)="sync.signIn()">用 Google 登入並開始同步</button></div>
        }
        @default {
          @if (sync.user(); as u) {
            <div class="sync-user">
              @if (u.photo) { <img [src]="u.photo" alt="" referrerpolicy="no-referrer" /> }
              <div>@if (u.name) { <b>{{ u.name }}</b><br /> }<small class="muted">{{ u.email }}</small></div>
              <span class="spacer"></span>
              <button type="button" class="btn btn--ghost btn--small" (click)="signOut()">登出</button>
            </div>
          }
          @if (sync.status() === 'offline') {
            <p class="hint">目前離線，照常記帳就好，連上網路後會自動上傳。</p>
          }
          @if (sync.error()) {
            <p class="form-error">{{ sync.error() }}</p>
            @if (sync.status() === 'denied') {
              <p class="hint">請確認這個 Google 帳號已經加進 Firebase 的安全規則允許名單（README 第 4 步）。</p>
            }
          }
        }
      }
    </section>

    <form class="form" (ngSubmit)="save()">
      <section class="card">
        <header class="card__head"><h3>🏡 家計簿名稱與照片</h3></header>
        <div class="ledger-id">
          <div class="ledger-id__photo">
            @if (photo()) {
              <img [src]="photo()" alt="目前的家計簿照片" />
            } @else {
              <app-mascot kind="piggy" [size]="64" label="預設的存錢小豬" />
            }
          </div>
          <div class="ledger-id__fields">
            <label class="field">
              <span>家計簿名稱</span>
              <input name="ledgerName" [(ngModel)]="draft.ledgerName" maxlength="20" placeholder="小家庭家計簿" />
            </label>
            <div class="toolbar">
              <label class="btn btn--ghost btn--small">📷 {{ photo() ? '更換照片' : '上傳照片' }}
                <input type="file" accept="image/*" hidden (change)="pickPhoto($event)" />
              </label>
              @if (photo()) {
                <button type="button" class="btn btn--ghost btn--small" (click)="photo.set('')">改回小豬</button>
              }
            </div>
            <p class="hint">會顯示在左上角。選好照片後可以拖曳、縮放決定要哪一塊，按「儲存設定」後生效。</p>
          </div>
        </div>
      </section>

      <section class="card">
        <header class="card__head"><h3>👨‍👩‍👧 家庭成員</h3></header>
        <div class="member-grid">
          @for (m of members; track m.id) {
            <div class="member">
              <app-mascot [kind]="m.id" [size]="72" [label]="m.who + '的大頭照'" [photo]="memberPhotos()[m.id]" />
              <div class="member__photo-actions">
                <label class="btn btn--ghost btn--small">📷 {{ memberPhotos()[m.id] ? '換照片' : '上傳照片' }}
                  <input type="file" accept="image/*" hidden (change)="pickMemberPhoto(m.id, $event)" />
                </label>
                @if (memberPhotos()[m.id]) {
                  <button type="button" class="btn btn--ghost btn--small" (click)="setMemberPhoto(m.id, '')">改回插畫</button>
                }
              </div>
              <label class="field">
                <span>{{ m.nameLabel }}</span>
                <input [name]="m.id" [(ngModel)]="draft[m.nameKey]" required />
              </label>
            </div>
          }
        </div>
        <p class="hint member-hint">大頭照會顯示在首頁、托育頁和報表的分攤結算。選好照片後可以拖曳、縮放決定要哪一塊，按「儲存設定」後生效。</p>
        <div class="field">
          <span>寶寶生日（或預產期）</span>
          <app-date-picker [(value)]="draft.babyBirthday" label="寶寶生日" [optional]="true" />
        </div>
        <label class="field">
          <span>共同開銷分攤比例：{{ draft.dadName }} {{ draft.dadShareRatio }}% ／ {{ draft.momName }} {{ 100 - draft.dadShareRatio }}%</span>
          <input type="range" name="ratio" min="0" max="100" step="5" [(ngModel)]="draft.dadShareRatio" />
        </label>
      </section>

      <section class="card">
        <header class="card__head"><h3>🏫 托嬰設定</h3></header>
        <div class="field-row">
          <label class="field">
            <span>托嬰中心／保母名稱</span>
            <input name="provider" [(ngModel)]="draft.daycare.providerName" placeholder="例如：小星星托嬰中心" />
          </label>
          <label class="field">
            <span>托育類型</span>
            <select name="dctype" [(ngModel)]="draft.daycare.type">
              @for (t of types; track t.id) { <option [value]="t.id">{{ t.label }}</option> }
            </select>
          </label>
        </div>
        <div class="field-row">
          <label class="field">
            <span>每月繳費日</span>
            <input type="number" name="due" min="1" max="28" [(ngModel)]="draft.daycare.dueDay" />
          </label>
          <label class="field">
            <span>每月補助直接折抵</span>
            <input appMoney name="offset" [(ngModel)]="draft.daycare.defaultSubsidyOffset" />
          </label>
        </div>
        <fieldset class="field">
          <legend>每月預設費用項目 <small class="hint">（「建立本月帳單」會套用）</small></legend>
          @for (item of items(); track $index) {
            <div class="item-row">
              <input [value]="item.label" (input)="patchItem($index, 'label', $event)" aria-label="項目名稱" />
              <input appMoney [money]="item.amount" (moneyChange)="patchAmount($index, $event ?? 0)" aria-label="金額" />
              <button type="button" class="icon-btn" (click)="removeItem($index)" aria-label="移除">✕</button>
            </div>
          }
          <button type="button" class="chip chip--small" (click)="addItem()">＋ 新增項目</button>
          <p class="hint">每月應繳約 {{ estimate() | twd }}</p>
        </fieldset>
        @if (ledger.books().length > 1) {
          <fieldset class="field">
            <legend>托嬰費繳費後自動記到</legend>
            <div class="chip-row" role="radiogroup" aria-label="托嬰費記到哪本帳本">
              @for (b of ledger.books(); track b.id) {
                <button type="button" class="chip" role="radio" [class.on]="childcareBook() === b.id" [attr.aria-checked]="childcareBook() === b.id"
                  [style.--book-color]="b.color" (click)="draft.childcareBookId = b.id"><app-emoji [icon]="b.icon" /> {{ b.name }}</button>
              }
            </div>
          </fieldset>
        }
      </section>

      <div class="form-actions">
        <span class="spacer"></span>
        <button type="submit" class="btn btn--primary">儲存設定</button>
      </div>
    </form>

    <section class="card">
      <header class="card__head"><h3>📚 帳本</h3></header>
      <p class="hint">點帳本可以改名、換圖示顏色、調整順序；勾選後可以一次刪除。</p>
      <div class="book-all">
        <label class="book-check">
          <input type="checkbox" class="checkbox" [checked]="allPicked()" [indeterminate]="picked().length > 0 && !allPicked()"
            (change)="toggleAll()" aria-label="全選帳本" />
          全選
        </label>
        @if (picked().length) { <span class="book-all__picked">已選 {{ picked().length }} 本</span> }
        <span class="spacer"></span>
        <button type="button" class="btn btn--small btn--add" (click)="bookEdit.set({})">＋ 新增帳本</button>
      </div>
      <div class="book-list">
        @for (b of ledger.books(); track b.id) {
          <div class="book-list__row" [class.is-picked]="isPicked(b.id)">
            <label class="book-check">
              <input type="checkbox" class="checkbox" [checked]="isPicked(b.id)" (change)="togglePick(b.id)"
                [attr.aria-label]="'勾選「' + b.name + '」'" />
            </label>
            <button type="button" class="tx-row" (click)="bookEdit.set({ book: b })">
              <span class="tx-row__icon" [style.background]="b.color"><app-emoji [icon]="b.icon" /></span>
              <span class="tx-row__main">
                <span class="tx-row__title">{{ b.name }}</span>
                <span class="tx-row__meta">{{ ledger.bookCount(b.id) }} 筆</span>
              </span>
              <span class="muted book-list__edit" aria-hidden="true">✏️</span>
            </button>
          </div>
        }
      </div>
      @if (picked().length) {
        <div class="book-del">
          @if (allPicked()) { <span class="book-del__warn">至少要留一本帳本</span> }
          <button type="button" class="btn btn--danger" [disabled]="allPicked()" (click)="deletingBooks.set(true)">刪除</button>
        </div>
      }
    </section>
    @if (cropping(); as c) {
      <app-photo-cropper [file]="c.file" [title]="c.title" (cropped)="applyCrop(c.target, $event)"
        (cancelled)="cropping.set(null)" (failed)="cropFailed()" />
    }
    @if (bookEdit(); as e) { <app-book-editor [book]="e.book" (closed)="bookEdit.set(null)" /> }
    @if (deletingBooks()) {
      <app-books-delete [ids]="picked()" (removed)="pickedIds.set([])" (closed)="deletingBooks.set(false)" />
    }

    <section class="card">
      <header class="card__head"><h3>💾 資料管理</h3></header>
      @if (sync.shared()) {
        <p class="muted small">資料已同步到雲端，爸媽的手機看到的是同一本帳。匯入、載入範例、清除全部都會讓兩支手機一起改變，動手前建議先匯出備份。</p>
      } @else {
        <p class="muted small">資料只存在這台裝置的瀏覽器中。換手機或清除瀏覽器前，記得先匯出備份。</p>
      }
      <div class="toolbar">
        <button type="button" class="btn btn--ghost" (click)="exportData()">⬇️ 匯出備份</button>
        <label class="btn btn--ghost">⬆️ 匯入備份
          <input type="file" accept="application/json" hidden (change)="importData($event)" />
        </label>
        <button type="button" class="btn btn--ghost" (click)="loadSample()">🧸 載入範例資料</button>
        <button type="button" class="btn btn--ghost danger" (click)="clearAll()">🗑️ 清除全部</button>
      </div>
    </section>

    <p class="credits muted small">
      帳本圖示來自 <a href="https://openmoji.org" target="_blank" rel="noopener">OpenMoji</a>，
      採用 <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> 授權。
    </p>
  `,
})
export class SettingsPage implements OnInit {
  private readonly store = inject(SettingsStore);
  private readonly storage = inject(StorageService);
  protected readonly sync = inject(SyncService);
  private readonly ui = inject(UiService);

  protected readonly types = (Object.keys(DAYCARE_TYPE_LABEL) as DaycareType[]).map((id) => ({
    id,
    label: DAYCARE_TYPE_LABEL[id],
  }));

  protected draft!: FamilySettings;
  protected readonly ledger = inject(LedgerStore);
  protected readonly bookEdit = signal<{ book?: Book } | null>(null);

  /** 勾選要刪除的帳本（已不存在的自動略過） */
  protected readonly pickedIds = signal<string[]>([]);
  protected readonly picked = computed(() => {
    const ids = new Set(this.pickedIds());
    return this.ledger.books().filter((b) => ids.has(b.id)).map((b) => b.id);
  });
  protected readonly allPicked = computed(() => this.picked().length === this.ledger.books().length);
  protected readonly deletingBooks = signal(false);

  protected isPicked(id: string): boolean {
    return this.picked().includes(id);
  }

  protected togglePick(id: string): void {
    this.pickedIds.set(this.isPicked(id) ? this.picked().filter((x) => x !== id) : [...this.picked(), id]);
  }

  protected toggleAll(): void {
    this.pickedIds.set(this.allPicked() ? [] : this.ledger.books().map((b) => b.id));
  }

  /** 表單中選的托嬰帳本（沒設定或已刪除 → 預設帳本） */
  protected childcareBook(): string {
    return this.ledger.book(this.draft.childcareBookId || undefined).id;
  }
  protected readonly items = signal<BillItem[]>([]);
  /** 上傳是非同步的，用 signal 讓預覽即時更新 */
  protected readonly photo = signal('');
  protected readonly memberPhotos = signal<Record<MemberId, string>>({ dad: '', mom: '', baby: '' });
  /** 正在裁切的照片（開著裁切視窗） */
  protected readonly cropping = signal<{ file: File; target: CropTarget; title: string } | null>(null);

  protected readonly members = [
    { id: 'dad', who: '爸爸', nameLabel: '爸爸的稱呼', nameKey: 'dadName' },
    { id: 'mom', who: '媽媽', nameLabel: '媽媽的稱呼', nameKey: 'momName' },
    { id: 'baby', who: '寶寶', nameLabel: '寶寶的小名', nameKey: 'babyName' },
  ] as const;

  ngOnInit(): void {
    const s = this.store.settings();
    this.draft = { ...s, daycare: { ...s.daycare } };
    this.items.set(s.daycare.defaultItems.map((i) => ({ ...i })));
    this.photo.set(s.ledgerPhoto);
    this.memberPhotos.set({ dad: s.dadPhoto, mom: s.momPhoto, baby: s.babyPhoto });
  }

  protected estimate(): number {
    const total = this.items().reduce((s, i) => s + (Number(i.amount) || 0), 0);
    return Math.max(0, total - (Number(this.draft.daycare.defaultSubsidyOffset) || 0));
  }

  protected patchAmount(index: number, amount: number): void {
    this.items.update((list) => list.map((it, i) => (i === index ? { ...it, amount } : it)));
  }

  protected patchItem(index: number, key: keyof BillItem, e: Event): void {
    const raw = (e.target as HTMLInputElement).value;
    this.items.update((list) =>
      list.map((it, i) => (i === index ? { ...it, [key]: key === 'amount' ? +raw : raw } : it)),
    );
  }

  protected addItem(): void {
    this.items.update((list) => [...list, { label: '', amount: 0 }]);
  }

  protected removeItem(index: number): void {
    this.items.update((list) => list.filter((_, i) => i !== index));
  }

  protected save(): void {
    const d = this.draft;
    this.store.update({
      ...d,
      ledgerName: d.ledgerName.trim() || DEFAULT_LEDGER_NAME,
      ledgerPhoto: this.photo(),
      dadPhoto: this.memberPhotos().dad,
      momPhoto: this.memberPhotos().mom,
      babyPhoto: this.memberPhotos().baby,
      dadName: d.dadName.trim() || '爸爸',
      momName: d.momName.trim() || '媽媽',
      babyName: d.babyName.trim() || '寶寶',
      dadShareRatio: Number(d.dadShareRatio),
      daycare: {
        ...d.daycare,
        dueDay: Math.min(28, Math.max(1, Number(d.daycare.dueDay) || 5)),
        defaultSubsidyOffset: Number(d.daycare.defaultSubsidyOffset) || 0,
        defaultItems: this.items()
          .filter((i) => i.label.trim())
          .map((i) => ({ label: i.label.trim(), amount: Number(i.amount) || 0 })),
      },
    });
    this.ui.notify('設定已儲存 🌷');
  }

  protected pickPhoto(e: Event): void {
    this.startCrop(e, 'ledger', '選擇家計簿照片範圍');
  }

  protected pickMemberPhoto(id: MemberId, e: Event): void {
    const who = this.members.find((m) => m.id === id)?.who ?? '';
    this.startCrop(e, id, `選擇${who}的大頭照範圍`);
  }

  protected setMemberPhoto(id: MemberId, url: string): void {
    this.memberPhotos.update((p) => ({ ...p, [id]: url }));
  }

  /** 選好照片後先開裁切視窗，讓使用者決定要哪一塊 */
  private startCrop(e: Event, target: CropTarget, title: string): void {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // 讓同一張照片可以再選一次
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.cropFailed();
      return;
    }
    this.cropping.set({ file, target, title });
  }

  protected applyCrop(target: CropTarget, url: string): void {
    if (target === 'ledger') this.photo.set(url);
    else this.setMemberPhoto(target, url);
    this.cropping.set(null);
  }

  protected cropFailed(): void {
    this.cropping.set(null);
    this.ui.notify('這張照片讀不進來，換一張試試 📷');
  }

  protected exportData(): void {
    const blob = new Blob([JSON.stringify(this.storage.snapshot(), null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `家計簿備份-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  protected async importData(e: Event): Promise<void> {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (typeof data !== 'object' || !data || !('transactions' in data || 'settings' in data)) {
        throw new Error('格式不符');
      }
      if (!confirm(`匯入會覆蓋目前所有資料${this.bothPhones()}，確定嗎？`)) return;
      this.replaceAll(data, '已匯入備份 📦');
    } catch {
      this.ui.notify('檔案格式不正確 😢');
    }
  }

  protected loadSample(): void {
    if (!confirm(`載入範例資料會覆蓋目前所有資料${this.bothPhones()}，確定嗎？`)) return;
    this.replaceAll(buildSampleData(), '已載入範例資料 🧸');
  }

  protected clearAll(): void {
    if (!confirm(`真的要清除所有資料嗎${this.bothPhones()}？建議先匯出備份。`)) return;
    this.replaceAll({}, '已清除所有資料');
  }

  protected async signOut(): Promise<void> {
    if (!confirm('登出後這支手機就不會再同步，確定嗎？（帳本會留一份在這支手機上）')) return;
    await this.sync.signOut();
  }

  protected statusLabel(): string {
    return {
      local: '只存在這台',
      'signed-out': '尚未登入',
      connecting: '連線中…',
      synced: '已同步',
      offline: '離線中',
      denied: '沒有權限',
      error: '同步出錯',
    }[this.sync.status()];
  }

  private bothPhones(): string {
    return this.sync.shared() ? '（爸媽兩支手機都會一起改）' : '';
  }

  /** 整本帳換掉；同步中會連雲端一起換，所以不用重新整理頁面 */
  private replaceAll(data: Record<string, unknown>, message: string): void {
    this.sync.replaceAll(data);
    this.ngOnInit(); // 表單改用新的設定
    this.ui.notify(message);
  }
}
