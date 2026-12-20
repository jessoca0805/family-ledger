import { DAYCARE_CATEGORY_ID } from '../data/categories';
import { BeneficiaryId, PayerId } from '../models/family';
import { Transaction, TransactionDraft, TxType } from '../models/ledger';

/** 解析 CSV（支援雙引號欄位、欄位內換行、"" 跳脫、BOM） */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** CSV 中的一筆，還沒決定付款人 */
export interface ImportRow {
  account: string;
  date: string;
  type: TxType;
  amount: number;
  categoryId: string;
  beneficiary: BeneficiaryId;
  note: string;
  /** 原始分類，預覽時顯示 */
  source: string;
}

const COLS = {
  date: ['日期'],
  account: ['帳戶', '帳本'],
  main: ['主分類', '分類'],
  sub: ['子分類'],
  amount: ['金額'],
  type: ['收入/支出', '收支'],
  memo: ['備忘文字', '備註'],
};

/** 讀取記帳 App 匯出的 CSV（日期、帳戶、主分類、子分類、金額、收入/支出、備忘文字） */
export function readLedgerCsv(text: string): ImportRow[] {
  const [header, ...body] = parseCsv(text);
  if (!header) return [];
  const names = header.map((h) => h.trim());
  const col = (keys: string[]) => names.findIndex((n) => keys.includes(n));
  const idx = {
    date: col(COLS.date),
    account: col(COLS.account),
    main: col(COLS.main),
    sub: col(COLS.sub),
    amount: col(COLS.amount),
    type: col(COLS.type),
    memo: col(COLS.memo),
  };
  if (idx.date < 0 || idx.amount < 0) throw new Error('找不到「日期」或「金額」欄位');

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const out: ImportRow[] = [];
  for (const r of body) {
    const date = normalizeDate(get(r, idx.date));
    const amount = Math.round(Math.abs(Number(get(r, idx.amount).replace(/[,$\s]/g, ''))));
    if (!date || !amount) continue;
    const main = get(r, idx.main);
    const sub = get(r, idx.sub);
    const account = get(r, idx.account);
    const type: TxType = get(r, idx.type).includes('收入') ? 'income' : 'expense';
    const categoryId = type === 'income' ? 'inc-other' : mapCategory(main, sub);
    const memo = get(r, idx.memo).replace(/\s*\n\s*/g, ' ');
    out.push({
      account,
      date,
      type,
      amount,
      categoryId,
      beneficiary: account === '小孩' || main === '小孩花費' ? 'baby' : 'family',
      note: [sub, memo].filter(Boolean).join(' · '),
      source: [main, sub].filter(Boolean).join('／'),
    });
  }
  return out;
}

function normalizeDate(s: string): string {
  const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
}

const has = (s: string, ...keys: string[]) => keys.some((k) => s.includes(k));

/** 把原 App 的主／子分類對應到本家計簿的分類 */
export function mapCategory(main: string, sub: string): string {
  switch (main) {
    case '食':
      if (has(sub, '買菜', '水果', '米', '好市多')) return 'groceries';
      if (has(sub, '點心', '飲料', '零食')) return 'snacks';
      return 'meals';
    case '房租':
      if (has(sub, '水費', '電費', '瓦斯')) return 'utilities';
      if (has(sub, '網路')) return 'telecom';
      return 'rent';
    case '繳費':
      if (has(sub, '電話', '網路')) return 'telecom';
      return 'other';
    case '住':
      return 'daily';
    case '行':
    case '汽車':
      return 'transport';
    case '衣':
      return 'clothing';
    case '醫療':
      return 'medical';
    case '保險':
      return 'insurance';
    case '禮物':
    case '節日':
      return 'social';
    case '小孩花費':
      if (has(sub, '尿布')) return 'baby-diaper';
      if (has(sub, '奶粉')) return 'baby-formula';
      if (has(sub, '回診', '產檢', '檢查', '疫苗')) return 'baby-medical';
      if (has(sub, '學費')) return DAYCARE_CATEGORY_ID;
      if (has(sub, '衣')) return 'baby-clothes';
      return 'baby-other';
    default:
      return 'other';
  }
}

/** CSV 的帳戶名稱；沒有帳戶的歸成一組 */
export const accountOf = (row: Pick<ImportRow, 'account'>) => row.account || '（無帳戶）';

export const toDraft = (row: ImportRow, payer: PayerId): TransactionDraft => ({
  date: row.date,
  type: row.type,
  amount: row.amount,
  categoryId: row.categoryId,
  payer,
  beneficiary: row.beneficiary,
  note: row.note,
  importAccount: accountOf(row),
});

/** 同日期、同金額、同分類、同備註視為已匯入過 */
export const txKey = (t: Pick<Transaction, 'date' | 'type' | 'amount' | 'categoryId' | 'note'>) =>
  `${t.date}|${t.type}|${t.amount}|${t.categoryId}|${t.note}`;
