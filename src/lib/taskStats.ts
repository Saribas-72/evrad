import { localDayOfIso } from './dates';
import { nextOccurrence, type Recurrence } from './recurrence';

export type OccurrenceStatus = 'done' | 'late' | 'missed' | 'pending';
export type Occurrence = { date: string; status: OccurrenceStatus; completedOn?: string };

export type SeriesStats = {
  occurrences: Occurrence[];
  current: number;
  /** Mevcut serinin başladığı tekrarın tarihi */
  currentSince: string | null;
  best: number;
  bestRange: [string, string] | null;
  done: number;
  late: number;
  missed: number;
  /** Tamamlanan / (tamamlanan + kaçırılan); bekleyen sayılmaz */
  rate: number | null;
  lastBreak: string | null;
  firstDate: string | null;
};

type Instance = { due_date: string | null; completed_at: string | null };

const MAX_STEPS = 2000;

/**
 * Tekrarlı bir görevin geçmişi. Görev tamamlanınca bir sonraki tekrar oluşturulduğu için
 * kaçırılan tekrarlar veritabanında satır olarak yer almaz; ardışık iki tekrar arasındaki
 * boşluğu tekrar kuralıyla doldurup "kaçırıldı" sayıyoruz.
 */
export function computeSeriesStats(instances: Instance[], rule: Recurrence, today: string): SeriesStats {
  const dated = instances
    .filter((i): i is Instance & { due_date: string } => !!i.due_date)
    .sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0));

  const occ: Occurrence[] = [];
  const fillMissed = (from: string, until: string) => {
    // from'dan sonraki, until'den önceki kural tarihleri
    let d = nextOccurrence(from, rule);
    for (let n = 0; d < until && n < MAX_STEPS; n++) {
      occ.push({ date: d, status: 'missed' });
      d = nextOccurrence(d, rule);
    }
  };

  dated.forEach((inst, i) => {
    if (i > 0) fillMissed(dated[i - 1].due_date, inst.due_date);
    if (inst.completed_at) {
      const on = localDayOfIso(inst.completed_at);
      occ.push({ date: inst.due_date, status: on <= inst.due_date ? 'done' : 'late', completedOn: on });
    } else {
      occ.push({ date: inst.due_date, status: inst.due_date < today ? 'missed' : 'pending' });
    }
  });

  // Son tekrar gecikmiş duruyorsa, bugüne kadar geçen diğer tekrarlar da kaçırılmıştır
  const last = dated[dated.length - 1];
  if (last && !last.completed_at && last.due_date < today) fillMissed(last.due_date, today);

  let run = 0;
  let runStart: string | null = null;
  let best = 0;
  let bestRange: [string, string] | null = null;
  let done = 0;
  let late = 0;
  let missed = 0;
  let lastBreak: string | null = null;

  for (const o of occ) {
    if (o.status === 'pending') continue;
    if (o.status === 'missed') {
      missed++;
      lastBreak = o.date;
      run = 0;
      runStart = null;
      continue;
    }
    if (o.status === 'done') done++;
    else late++;
    if (run === 0) runStart = o.date;
    run++;
    if (run > best) {
      best = run;
      bestRange = [runStart!, o.date];
    }
  }

  const counted = done + late + missed;
  return {
    occurrences: occ,
    current: run,
    currentSince: run ? runStart : null,
    best,
    bestRange,
    done,
    late,
    missed,
    rate: counted ? (done + late) / counted : null,
    lastBreak,
    firstDate: occ[0]?.date ?? null,
  };
}
