import { mapCategory, parseCsv, readLedgerCsv } from './csv-import';

describe('csv import', () => {
  it('parses quoted fields with commas, quotes and newlines', () => {
    const rows = parseCsv('\uFEFF"a","b,c"\n"x ""y""","line1\nline2"\r\n');
    expect(rows).toEqual([
      ['a', 'b,c'],
      ['x "y"', 'line1\nline2'],
    ]);
  });

  it('reads ledger export rows and maps categories', () => {
    const csv = [
      '"日期","帳戶","主分類","子分類","金額","收入/支出","付款人","地點","發票號碼","發票明細","備忘文字"',
      '"2026-10-31","共同包","食","買菜","998","支出","","","","",""',
      '"2026-10-30","共同包","禮物","伴手禮","830","支出","","","","","卷卷"',
      '"2026-10-28","小孩","小孩花費","尿布","309","支出","","","","",""',
      '"2026-10-05","共同包","房租","房租","32000","支出","","","","",""',
    ].join('\n');
    const rows = readLedgerCsv(csv);
    expect(rows.length).toBe(4);
    expect(rows[0]).toMatchObject({ account: '共同包', date: '2026-10-31', amount: 998, categoryId: 'groceries', note: '買菜' });
    expect(rows[1]).toMatchObject({ categoryId: 'social', note: '伴手禮 · 卷卷' });
    expect(rows[2]).toMatchObject({ categoryId: 'baby-diaper', beneficiary: 'baby' });
    expect(rows[3].categoryId).toBe('rent');
  });

  it('maps common categories', () => {
    expect(mapCategory('食', '晚餐')).toBe('meals');
    expect(mapCategory('食', '飲料')).toBe('snacks');
    expect(mapCategory('房租', '網路')).toBe('telecom');
    expect(mapCategory('住', '日常用品')).toBe('daily');
    expect(mapCategory('狗狗', '住宿')).toBe('other');
  });
});
