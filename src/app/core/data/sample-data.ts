import { ChildcareBill, Subsidy } from '../models/childcare';
import { FamilySettings } from '../models/family';
import { Transaction } from '../models/ledger';
import { DEFAULT_SETTINGS } from '../stores/settings.store';
import { dayInMonth, shiftMonth, currentMonth, toDateStr, uid } from '../utils/date';
import { DAYCARE_CATEGORY_ID, SUBSIDY_CATEGORY_ID } from './categories';

/** 產生最近三個月的範例資料，讓新使用者看看畫面長什麼樣子 */
export function buildSampleData(): Record<string, unknown> {
  const now = currentMonth();
  const months = [shiftMonth(now, -2), shiftMonth(now, -1), now];
  const birth = new Date();
  birth.setMonth(birth.getMonth() - 7);

  const settings: FamilySettings = {
    ...DEFAULT_SETTINGS,
    babyName: '小湯圓',
    babyBirthday: toDateStr(birth),
    daycare: {
      ...DEFAULT_SETTINGS.daycare,
      providerName: '小星星托嬰中心',
      defaultSubsidyOffset: 13000,
    },
  };

  const tx: Transaction[] = [];
  const bills: ChildcareBill[] = [];
  const subsidies: Subsidy[] = [];
  const add = (t: Omit<Transaction, 'id' | 'createdAt'>) =>
    tx.push({ ...t, id: uid(), createdAt: new Date().toISOString() });

  months.forEach((m, idx) => {
    const isCurrent = idx === months.length - 1;
    add({ date: dayInMonth(m, 5), type: 'income', amount: 52000, categoryId: 'salary', payer: 'dad', beneficiary: 'family', note: '爸爸薪水' });
    add({ date: dayInMonth(m, 10), type: 'income', amount: 46000, categoryId: 'salary', payer: 'mom', beneficiary: 'family', note: '媽媽薪水' });
    add({ date: dayInMonth(m, 1), type: 'expense', amount: 22000, categoryId: 'rent', payer: 'shared', beneficiary: 'family', note: '房租' });
    add({ date: dayInMonth(m, 12), type: 'expense', amount: 1850 + idx * 120, categoryId: 'utilities', payer: 'dad', beneficiary: 'family', note: '電費＋水費' });
    add({ date: dayInMonth(m, 15), type: 'expense', amount: 999, categoryId: 'telecom', payer: 'mom', beneficiary: 'family', note: '網路' });
    [3, 9, 16, 23].forEach((d, i) =>
      add({ date: dayInMonth(m, d), type: 'expense', amount: 1200 + i * 180, categoryId: 'groceries', payer: i % 2 ? 'mom' : 'dad', beneficiary: 'family', note: '市場買菜' }),
    );
    [6, 13, 20].forEach((d) =>
      add({ date: dayInMonth(m, d), type: 'expense', amount: 680, categoryId: 'meals', payer: 'shared', beneficiary: 'family', note: '週末外食' }),
    );
    add({ date: dayInMonth(m, 8), type: 'expense', amount: 2400, categoryId: 'baby-formula', payer: 'mom', beneficiary: 'baby', note: '奶粉 2 罐' });
    add({ date: dayInMonth(m, 18), type: 'expense', amount: 1100, categoryId: 'baby-diaper', payer: 'dad', beneficiary: 'baby', note: '尿布一箱' });
    add({ date: dayInMonth(m, 21), type: 'expense', amount: 850, categoryId: 'daily', payer: 'mom', beneficiary: 'family', note: '衛生紙、洗衣精' });

    const bill: ChildcareBill = {
      id: uid(),
      month: m,
      providerName: settings.daycare.providerName,
      items: settings.daycare.defaultItems.map((i) => ({ ...i })),
      subsidyOffset: settings.daycare.defaultSubsidyOffset,
      dueDate: dayInMonth(m, 5),
      status: 'unpaid',
      note: '',
    };
    if (!isCurrent) {
      const net = bill.items.reduce((s, i) => s + i.amount, 0) - bill.subsidyOffset;
      const id = uid();
      tx.push({ id, createdAt: new Date().toISOString(), date: dayInMonth(m, 4), type: 'expense', amount: net, categoryId: DAYCARE_CATEGORY_ID, payer: 'shared', beneficiary: 'baby', note: `${Number(m.slice(5))} 月托嬰費・${bill.providerName}`, source: { kind: 'childcare-bill', refId: bill.id } });
      Object.assign(bill, { status: 'paid', paidDate: dayInMonth(m, 4), paidBy: 'shared', transactionId: id });
    }
    bills.push(bill);
  });

  // 一次性的生育補助：已入帳
  const grant: Subsidy = { id: uid(), kind: 'birth-grant', title: '縣市生育津貼', period: months[0], amount: 20000, status: 'received', appliedDate: dayInMonth(months[0], 2), receivedDate: dayInMonth(months[0], 25), receivedBy: 'mom', note: '' };
  const grantTx = uid();
  grant.transactionId = grantTx;
  tx.push({ id: grantTx, createdAt: new Date().toISOString(), date: grant.receivedDate!, type: 'income', amount: grant.amount, categoryId: SUBSIDY_CATEGORY_ID, payer: 'mom', beneficiary: 'baby', note: `${grant.title}（${Number(months[0].slice(5))} 月）`, source: { kind: 'subsidy', refId: grant.id } });
  subsidies.push(grant);
  subsidies.push({ id: uid(), kind: 'local-bonus', title: '地方托育加碼', period: months[2], amount: 3000, status: 'applied', appliedDate: dayInMonth(months[2], 3), note: '等公所通知' });

  return { settings, transactions: tx, 'childcare-bills': bills, subsidies };
}
