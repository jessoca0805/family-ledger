import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DEFAULT_LEDGER_NAME, SettingsStore } from '../../core/stores/settings.store';
import { toSquareThumbnail } from '../../core/utils/image';
import { StorageService } from '../../core/services/storage.service';
import { UiService } from '../../core/services/ui.service';
import { buildSampleData } from '../../core/data/sample-data';
import { DAYCARE_TYPE_LABEL, DaycareType, FamilySettings } from '../../core/models/family';
import { BillItem } from '../../core/models/childcare';
import { todayStr } from '../../core/utils/date';
import { Mascot } from '../../shared/components/mascot';
import { TwdPipe } from '../../shared/pipes/twd.pipe';

@Component({
  selector: 'app-settings-page',
  imports: [FormsModule, Mascot, TwdPipe],
  template: `
    <header class="page-head"><h1>設定</h1></header>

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
            <p class="hint">會顯示在左上角。照片會自動裁成正方形，按「儲存設定」後生效。</p>
          </div>
        </div>
      </section>

      <section class="card">
        <header class="card__head"><h3>👨‍👩‍👧 家庭成員</h3></header>
        <div class="member-grid">
          <label class="field member">
            <app-mascot kind="dad" [size]="52" label="爸爸" />
            <span>爸爸的稱呼</span>
            <input name="dad" [(ngModel)]="draft.dadName" required />
          </label>
          <label class="field member">
            <app-mascot kind="mom" [size]="52" label="媽媽" />
            <span>媽媽的稱呼</span>
            <input name="mom" [(ngModel)]="draft.momName" required />
          </label>
          <label class="field member">
            <app-mascot kind="baby" [size]="52" label="寶寶" />
            <span>寶寶的小名</span>
            <input name="baby" [(ngModel)]="draft.babyName" required />
          </label>
        </div>
        <label class="field">
          <span>寶寶生日（或預產期）</span>
          <input type="date" name="birthday" [(ngModel)]="draft.babyBirthday" />
        </label>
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
            <input type="number" name="offset" min="0" [(ngModel)]="draft.daycare.defaultSubsidyOffset" />
          </label>
        </div>
        <fieldset class="field">
          <legend>每月預設費用項目 <small class="hint">（「建立本月帳單」會套用）</small></legend>
          @for (item of items(); track $index) {
            <div class="item-row">
              <input [value]="item.label" (input)="patchItem($index, 'label', $event)" aria-label="項目名稱" />
              <input type="number" min="0" [value]="item.amount" (input)="patchItem($index, 'amount', $event)" aria-label="金額" />
              <button type="button" class="icon-btn" (click)="removeItem($index)" aria-label="移除">✕</button>
            </div>
          }
          <button type="button" class="chip chip--small" (click)="addItem()">＋ 新增項目</button>
          <p class="hint">每月應繳約 {{ estimate() | twd }}</p>
        </fieldset>
      </section>

      <div class="form-actions">
        <span class="spacer"></span>
        <button type="submit" class="btn btn--primary">儲存設定</button>
      </div>
    </form>

    <section class="card">
      <header class="card__head"><h3>💾 資料管理</h3></header>
      <p class="muted small">資料只存在這台裝置的瀏覽器中。換手機或清除瀏覽器前，記得先匯出備份；爸媽兩人可用匯出／匯入交換資料。</p>
      <div class="toolbar">
        <button type="button" class="btn btn--ghost" (click)="exportData()">⬇️ 匯出備份</button>
        <label class="btn btn--ghost">⬆️ 匯入備份
          <input type="file" accept="application/json" hidden (change)="importData($event)" />
        </label>
        <button type="button" class="btn btn--ghost" (click)="loadSample()">🧸 載入範例資料</button>
        <button type="button" class="btn btn--ghost danger" (click)="clearAll()">🗑️ 清除全部</button>
      </div>
    </section>
  `,
})
export class SettingsPage implements OnInit {
  private readonly store = inject(SettingsStore);
  private readonly storage = inject(StorageService);
  private readonly ui = inject(UiService);

  protected readonly types = (Object.keys(DAYCARE_TYPE_LABEL) as DaycareType[]).map((id) => ({
    id,
    label: DAYCARE_TYPE_LABEL[id],
  }));

  protected draft!: FamilySettings;
  protected readonly items = signal<BillItem[]>([]);
  /** 上傳是非同步的，用 signal 讓預覽即時更新 */
  protected readonly photo = signal('');

  ngOnInit(): void {
    const s = this.store.settings();
    this.draft = { ...s, daycare: { ...s.daycare } };
    this.items.set(s.daycare.defaultItems.map((i) => ({ ...i })));
    this.photo.set(s.ledgerPhoto);
  }

  protected estimate(): number {
    const total = this.items().reduce((s, i) => s + (Number(i.amount) || 0), 0);
    return Math.max(0, total - (Number(this.draft.daycare.defaultSubsidyOffset) || 0));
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

  protected async pickPhoto(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // 讓同一張照片可以再選一次
    if (!file) return;
    try {
      this.photo.set(await toSquareThumbnail(file));
    } catch {
      this.ui.notify('這張照片讀不進來，換一張試試 📷');
    }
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
      if (!confirm('匯入會覆蓋目前所有資料，確定嗎？')) return;
      this.storage.restore(data);
      location.reload();
    } catch {
      this.ui.notify('檔案格式不正確 😢');
    }
  }

  protected loadSample(): void {
    if (!confirm('載入範例資料會覆蓋目前所有資料，確定嗎？')) return;
    this.storage.restore(buildSampleData());
    location.reload();
  }

  protected clearAll(): void {
    if (!confirm('真的要清除所有資料嗎？建議先匯出備份。')) return;
    this.storage.clear();
    location.reload();
  }
}
