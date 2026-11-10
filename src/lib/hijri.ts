// Hicri takvim: 1440–1461 arası Ümmü'l-Kurâ ay başlangıçları (Diyanet'in bayram günleriyle örtüşür),
// bu aralığın dışında tablo usulü (aritmetik) hesap.

export const HIJRI_MONTHS = [
  'Muharrem', 'Safer', 'Rebiülevvel', 'Rebiülahir', 'Cemaziyelevvel', 'Cemaziyelahir',
  'Recep', 'Şaban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce',
];

function gregorianToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

/** 1 Muharrem 1440 = 2018-09-11'den başlayarak her ayın uzunluğu: 1 = 30 gün, 0 = 29 gün */
const UQ_START = Date.UTC(2018, 8, 11);
const UQ_MONTHS = [
  '010111010100101011011010010101011010101010101011010110010101',
  '011101001001011101100100101110101010010110110101001010110110',
  '101001010110111001001101101100100101101101010010101101101010',
  '010110101101001010101110100100101111010010010111011001001011',
  '01101010010101101010110',
].join('');

function umalqura(date: Date) {
  let days = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - UQ_START) / 86_400_000);
  if (days < 0) return null;
  for (let i = 0; i < UQ_MONTHS.length; i++) {
    const len = UQ_MONTHS[i] === '1' ? 30 : 29;
    if (days < len) return { year: 1440 + Math.floor(i / 12), month: (i % 12) + 1, day: days + 1 };
    days -= len;
  }
  return null;
}

export function toHijri(date: Date): { year: number; month: number; day: number } {
  return umalqura(date) ?? tabular(date);
}

function tabular(date: Date): { year: number; month: number; day: number } {
  const jd = gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate());
  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { year, month, day };
}

export function formatHijri(date: Date): string {
  const h = toHijri(date);
  return `${h.day} ${HIJRI_MONTHS[h.month - 1]} ${h.year}`;
}
