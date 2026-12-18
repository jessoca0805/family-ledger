import { computed, Injectable } from '@angular/core';
import { syncedValue } from '../sync/synced-state';
import { BeneficiaryId, FamilySettings, PayerId } from '../models/family';

export const DEFAULT_LEDGER_NAME = '小家庭家計簿';

export const DEFAULT_SETTINGS: FamilySettings = {
  ledgerName: DEFAULT_LEDGER_NAME,
  ledgerPhoto: '',
  dadName: '爸爸',
  momName: '媽媽',
  babyName: '寶寶',
  dadPhoto: '',
  momPhoto: '',
  babyPhoto: '',
  babyBirthday: '',
  dadShareRatio: 50,
  daycare: {
    providerName: '',
    type: 'quasi-public',
    dueDay: 5,
    defaultItems: [
      { label: '月費', amount: 18000 },
      { label: '餐點費', amount: 1500 },
      { label: '雜費／用品', amount: 500 },
    ],
    defaultSubsidyOffset: 0,
  },
};

@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly state = syncedValue<FamilySettings>('settings', DEFAULT_SETTINGS);

  readonly settings = computed<FamilySettings>(() => {
    const s = this.state();
    return { ...DEFAULT_SETTINGS, ...s, daycare: { ...DEFAULT_SETTINGS.daycare, ...s.daycare } };
  });

  readonly payerOptions = computed<{ id: PayerId; label: string }[]>(() => [
    { id: 'dad', label: this.settings().dadName },
    { id: 'mom', label: this.settings().momName },
    { id: 'shared', label: '共同帳戶' },
  ]);

  readonly beneficiaryOptions = computed<{ id: BeneficiaryId; label: string }[]>(() => [
    { id: 'family', label: '全家' },
    { id: 'baby', label: this.settings().babyName },
    { id: 'dad', label: this.settings().dadName },
    { id: 'mom', label: this.settings().momName },
  ]);

  update(patch: Partial<FamilySettings>): void {
    this.state.update((s) => ({ ...s, ...patch }));
  }

  payerLabel(id: PayerId | undefined): string {
    return this.payerOptions().find((p) => p.id === id)?.label ?? '';
  }

  beneficiaryLabel(id: BeneficiaryId): string {
    return this.beneficiaryOptions().find((b) => b.id === id)?.label ?? '';
  }
}
