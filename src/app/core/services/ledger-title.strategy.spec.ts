import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SettingsStore } from '../stores/settings.store';
import { LedgerTitleStrategy } from './ledger-title.strategy';

@Component({ template: '' })
class Blank {}

describe('LedgerTitleStrategy', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'tx', title: '記帳本', component: Blank }]),
        { provide: TitleStrategy, useClass: LedgerTitleStrategy },
      ],
    });
  });

  it('combines the page title with the ledger name and follows renames', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/tx');
    TestBed.tick();
    expect(document.title).toBe('記帳本・小家庭家計簿');

    TestBed.inject(SettingsStore).update({ ledgerName: '阿明家的小金庫' });
    TestBed.tick();
    expect(document.title).toBe('記帳本・阿明家的小金庫');
  });
});
