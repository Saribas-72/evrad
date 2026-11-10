import { addDays, diffDays } from './dates';

export type Streak = { current: number; best: number; doneToday: boolean };

/** Her gün en az bir görev tamamlandıkça seri sürer. Bugün henüz tamamlanmadıysa dünkü seri hâlâ canlı sayılır. */
export function computeStreak(byDay: Record<string, number>, today: string): Streak {
  const doneToday = (byDay[today] ?? 0) > 0;
  let current = 0;
  let d = doneToday ? today : addDays(today, -1);
  while ((byDay[d] ?? 0) > 0) {
    current += 1;
    d = addDays(d, -1);
  }

  const days = Object.keys(byDay).filter((k) => byDay[k] > 0).sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && diffDays(days[i], days[i - 1]) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current), doneToday };
}
