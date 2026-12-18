import { TestBed } from '@angular/core/testing';
import { SyncService } from './sync.service';
import { FIREBASE_OPTIONS } from './firebase.config';
import { LedgerStore } from '../stores/ledger.store';
import { SettingsStore } from '../stores/settings.store';
import { buildSampleData } from '../data/sample-data';

describe('SyncService (未設定 Firebase)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: FIREBASE_OPTIONS, useValue: null }] });
  });

  it('stays local-only and keeps data in this browser', () => {
    const sync = TestBed.inject(SyncService);
    const ledger = TestBed.inject(LedgerStore);
    expect(sync.status()).toBe('local');
    expect(sync.shared()).toBe(false);

    ledger.add({
      date: '2026-12-18', type: 'expense', amount: 1280, categoryId: 'groceries',
      payer: 'mom', beneficiary: 'family', note: '全聯',
    });
    const saved = JSON.parse(localStorage.getItem('family-ledger:v1:transactions')!);
    expect(saved.length).toBe(1);
    expect(saved[0].amount).toBe(1280);
  });

  it('replaceAll swaps every store without reloading the page', () => {
    const sync = TestBed.inject(SyncService);
    const ledger = TestBed.inject(LedgerStore);
    const settings = TestBed.inject(SettingsStore);

    const sample = buildSampleData();
    sync.replaceAll(sample);
    expect(ledger.transactions().length).toBe((sample['transactions'] as unknown[]).length);

    sync.replaceAll({});
    expect(ledger.transactions().length).toBe(0);
    expect(settings.settings().ledgerName).toBe('小家庭家計簿');
  });
});
