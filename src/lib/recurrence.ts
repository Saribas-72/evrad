import { addDays, addMonths, weekdayMon } from './dates';

export type Recurrence = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export const RECURRENCE_OPTIONS: { value: Recurrence | null; label: string }[] = [
  { value: null, label: 'Tekrarlanmaz' },
  { value: 'daily', label: 'Her gün' },
  { value: 'weekdays', label: 'Hafta içi her gün' },
  { value: 'weekly', label: 'Her hafta' },
  { value: 'monthly', label: 'Her ay' },
  { value: 'yearly', label: 'Her yıl' },
];

export function recurrenceLabel(r: Recurrence | null): string {
  return RECURRENCE_OPTIONS.find((o) => o.value === r)?.label ?? 'Tekrarlanmaz';
}

export function nextOccurrence(from: string, rule: Recurrence): string {
  switch (rule) {
    case 'daily':
      return addDays(from, 1);
    case 'weekdays': {
      let d = addDays(from, 1);
      while (weekdayMon(d) > 4) d = addDays(d, 1);
      return d;
    }
    case 'weekly':
      return addDays(from, 7);
    case 'monthly':
      return addMonths(from, 1);
    case 'yearly':
      return addMonths(from, 12);
  }
}
