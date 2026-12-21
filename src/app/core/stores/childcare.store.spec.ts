import { TestBed } from '@angular/core/testing';
import { ChildcareStore } from './childcare.store';
import { LedgerStore } from './ledger.store';
import { DAYCARE_CATEGORY_ID, SUBSIDY_CATEGORY_ID } from '../data/categories';

describe('ChildcareStore', () => {
  let store: ChildcareStore;
  let ledger: LedgerStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(ChildcareStore);
    ledger = TestBed.inject(LedgerStore);
  });

  const addBill = () => {
    store.saveBill({
      month: '2026-03',
      providerName: '小星星',
      items: [
        { label: '月費', amount: 18000 },
        { label: '餐點費', amount: 1500 },
      ],
      subsidyOffset: 13000,
      dueDate: '2026-03-05',
      note: '',
    });
    return store.bills()[0];
  };

  it('paying a bill records the net amount as a daycare expense', () => {
    const bill = addBill();
    store.payBill(bill.id, '2026-03-04', 'dad');

    const tx = ledger.transactions();
    expect(tx.length).toBe(1);
    expect(tx[0].amount).toBe(6500);
    expect(tx[0].categoryId).toBe(DAYCARE_CATEGORY_ID);
    expect(tx[0].source).toEqual({ kind: 'childcare-bill', refId: bill.id });
    expect(store.bills()[0].status).toBe('paid');
  });

  it('editing a paid bill keeps the ledger amount in sync; unpaying removes it', () => {
    const bill = addBill();
    store.payBill(bill.id, '2026-03-04', 'mom');
    store.saveBill({ ...store.bills()[0], subsidyOffset: 10000 }, bill.id);
    expect(ledger.transactions()[0].amount).toBe(9500);

    store.unpayBill(bill.id);
    expect(ledger.transactions().length).toBe(0);
    expect(store.bills()[0].status).toBe('unpaid');
  });

  describe('繳費時帳本裡已經記過', () => {
    const own = (patch: Partial<Parameters<LedgerStore['add']>[0]> = {}) =>
      ledger.add({
        date: '2026-03-04', type: 'expense', amount: 6500, categoryId: DAYCARE_CATEGORY_ID,
        payer: 'mom', beneficiary: 'baby', note: '3 月學費', ...patch,
      });

    it('找得到自己記的那筆，金額越接近排越前面；太久以前、別的分類、自動產生的都不算', () => {
      const bill = addBill();
      const near = own({ amount: 6000, date: '2026-03-02' });
      const exact = own({ date: '2026-03-20' });
      own({ date: '2025-12-04' }); // 太早
      own({ categoryId: 'groceries', note: '買菜' }); // 別的分類
      const byNote = own({ categoryId: 'baby-other', note: '保母費', amount: 100 });
      expect(store.billMatches(bill.id).map((t) => t.id)).toEqual([exact.id, near.id, byNote.id]);
    });

    it('連到那筆：不新增、標成已繳；取消已繳或刪帳單時那筆留著', () => {
      const bill = addBill();
      const mine = own({ payer: 'dad' });
      store.linkBill(bill.id, mine.id);

      expect(ledger.transactions().length).toBe(1);
      expect(store.bills()[0]).toMatchObject({ status: 'paid', paidDate: '2026-03-04', paidBy: 'dad', transactionId: mine.id, linked: true });
      // 已經連過的不會再被別張帳單找到
      expect(store.billMatches(bill.id)).toEqual([]);

      store.saveBill({ ...store.bills()[0], subsidyOffset: 10000 }, bill.id);
      expect(ledger.transactions()[0]).toMatchObject({ amount: 6500, note: '3 月學費' });

      store.unpayBill(bill.id);
      expect(ledger.transactions().length).toBe(1);
      expect(store.bills()[0].linked).toBeUndefined();

      store.linkBill(bill.id, mine.id);
      store.removeBill(bill.id);
      expect(ledger.transactions().map((t) => t.id)).toEqual([mine.id]);
    });

    it('繳費可以指定帳本；預設是設定選的，沒設定就用自己記托嬰費最多的那本', () => {
      const kid = ledger.addBook({ name: '寶寶', icon: '🧸', color: '#dbe8f3' });
      expect(store.defaultBillBook()).toBe(ledger.books()[0].id);
      own({ bookId: kid.id, date: '2026-01-04' });
      expect(store.defaultBillBook()).toBe(kid.id);

      const bill = addBill();
      store.payBill(bill.id, '2026-03-04', 'mom', kid.id);
      const auto = ledger.transactions().find((t) => t.source)!;
      expect(auto.bookId).toBe(kid.id);
    });
  });

  it('receiving a subsidy creates income', () => {
    store.saveSubsidy(
      { kind: 'parenting-allowance', title: '育兒津貼', period: '2026-11', startDate: '2026-11-15', amount: 5000, status: 'approved', note: '' },
    );
    store.saveSubsidy(
      { kind: 'parenting-allowance', title: '育兒津貼', period: '2026-12', startDate: '2026-12-15', amount: 5000, status: 'approved', note: '' },
    );
    expect(store.subsidies().length).toBe(2);

    const first = store.subsidies().find((s) => s.period === '2026-11')!;
    store.receiveSubsidy(first.id, '2026-11-25', 'mom');
    const income = ledger.transactions()[0];
    expect(income.type).toBe('income');
    expect(income.categoryId).toBe(SUBSIDY_CATEGORY_ID);

    const stats = store.yearStats(2026);
    // 補助一律視為已入帳：統計包含全部補助
    expect(stats.subsidyReceived).toBe(10000);
    expect(stats.subsidyCount).toBe(2);
  });

  it("adds and renames subsidy kinds, renaming matching subsidies", () => {
    const custom = store.addKind("台北加碼");
    expect(store.subsidyKinds().some((k) => k.id === custom.id && k.label === "台北加碼")).toBe(true);
    store.saveSubsidy({ kind: custom.id, title: "台北加碼", period: "2026-12", startDate: "2026-12-01", amount: 2000, status: "planned", note: "" });
    expect(store.canRemoveKind(custom.id)).toBe(false);

    store.renameKind(custom.id, "台北育兒加碼");
    expect(store.kindMeta(custom.id).label).toBe("台北育兒加碼");
    expect(store.subsidies()[0].title).toBe("台北育兒加碼");

    store.renameKind("birth-grant", "生育津貼");
    expect(store.kindMeta("birth-grant").label).toBe("生育津貼");
    expect(store.canRemoveKind("birth-grant")).toBe(false);
  });

  it("changes a kind icon and manages bank accounts", () => {
    store.renameKind("birth-grant", store.kindMeta("birth-grant").label, "🤰");
    expect(store.kindMeta("birth-grant").icon).toBe("🤰");

    const post = store.addAccount("郵局", "mom");
    expect(store.addAccount(" 郵局 ", "mom").id).toBe(post.id);
    expect(store.accountLabel(post.id)).toBe("郵局・媽媽");
    store.saveSubsidy({ kind: "birth-grant", title: "生育補助", period: "2026-10", amount: 13000, accountId: post.id, status: "planned", note: "" });
    expect(store.canRemoveAccount(post.id)).toBe(false);
    const ctbc = store.addAccount("中國信託", "baby");
    store.removeAccount(ctbc.id);
    expect(store.accounts().map((a) => a.bank)).toEqual(["郵局"]);
  });
});
