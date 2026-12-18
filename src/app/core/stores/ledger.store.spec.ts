import { TestBed } from '@angular/core/testing';
import { LedgerStore } from './ledger.store';
import { categoryById } from '../data/categories';

describe('LedgerStore categories', () => {
  let ledger: LedgerStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    ledger = TestBed.inject(LedgerStore);
  });

  it('adds, edits and removes categories', () => {
    const pet = ledger.addCategory({ name: ' 寵物 ', icon: '🐶', type: 'expense', group: '生活' });
    expect(categoryById(pet.id)).toMatchObject({ name: '寵物', icon: '🐶', group: '生活' });
    expect(ledger.categories().some((c) => c.id === pet.id)).toBe(true);

    ledger.editCategory('rent', '房租房貸', '🏡');
    expect(categoryById('rent')).toMatchObject({ name: '房租房貸', icon: '🏡', group: '居住' });

    ledger.add({ date: '2026-12-01', type: 'expense', amount: 300, categoryId: pet.id, payer: 'mom', beneficiary: 'family', note: '' });
    // 用過的分類刪除後從選單消失，但舊帳仍查得到名稱
    ledger.removeCategory(pet.id);
    expect(categoryById(pet.id).name).toBe('寵物');
    expect(ledger.groupsFor('expense').find((g) => g.name === '生活')!.items.some((c) => c.id === pet.id)).toBe(false);

    const tmp = ledger.addCategory({ name: '暫時', icon: '📦', type: 'expense', group: '其他' });
    ledger.removeCategory(tmp.id);
    expect(ledger.categories().some((c) => c.id === tmp.id)).toBe(false);
  });

  it('adds and removes category groups', () => {
    expect(ledger.addGroup('寵物', 'expense')).toBe(true);
    expect(ledger.addGroup('寵物', 'expense')).toBe(false);
    expect(ledger.groupsFor('expense').at(-1)).toEqual({ name: '寵物', items: [] });

    ledger.removeGroup('飲食', 'expense');
    expect(ledger.groupsFor('expense').map((g) => g.name)).toEqual(['居住', '生活', '寶寶', '其他', '寵物']);
    expect(categoryById('meals').name).toBe('伙食外食');
  });
});
