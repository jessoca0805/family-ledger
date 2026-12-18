const pad = (n: number) => String(n).padStart(2, '0');

export const toDateStr = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayStr = (): string => toDateStr(new Date());

/** YYYY-MM-DD → YYYY-MM */
export const monthOf = (date: string): string => date.slice(0, 7);

export const currentMonth = (): string => monthOf(todayStr());

export const shiftMonth = (month: string, delta: number): string => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export const monthLabel = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return `${y} 年 ${m} 月`;
};

/** 某月的第 day 天（超過月底則取月底） */
export const dayInMonth = (month: string, day: number): string => {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${month}-${pad(Math.min(Math.max(1, day), last))}`;
};

export const weekdayLabel = (date: string): string =>
  '日一二三四五六'[new Date(`${date}T00:00:00`).getDay()];

/** 寶寶年齡：「3 個月又 12 天」或「1 歲 2 個月」 */
export const babyAgeText = (birthday: string, today = todayStr()): string => {
  if (!birthday) return '';
  const b = new Date(`${birthday}T00:00:00`);
  const t = new Date(`${today}T00:00:00`);
  if (t < b) {
    const days = Math.round((b.getTime() - t.getTime()) / 86_400_000);
    return `預產期倒數 ${days} 天`;
  }
  let months = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
  if (t.getDate() < b.getDate()) months--;
  const anchor = new Date(b.getFullYear(), b.getMonth() + months, b.getDate());
  const days = Math.round((t.getTime() - anchor.getTime()) / 86_400_000);
  if (months < 1) return `出生第 ${days + 1} 天`;
  if (months < 24) return days ? `${months} 個月又 ${days} 天` : `滿 ${months} 個月`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years} 歲 ${rest} 個月` : `${years} 歲`;
};

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
