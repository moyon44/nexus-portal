import db from '../db.js';

/**
 * The evening horse race (frontend components/HorseRace.tsx). From 8 pm
 * (Paris time) a day's race can be watched: the services run, and the day's
 * health decides the order — uptime first, then fewer outages, then the
 * fastest answers. The last one wears a dunce cap on its tile the next day.
 *
 * The field: the eight services opened most in the last 30 days, plus the
 * day's worst if it isn't among them. A day's result is computed once and
 * kept, so every device shows the same race; a day nobody watched is worked
 * out when it's asked for (samples are kept 7 days).
 */

const TZ = 'Europe/Paris';
const OPENS_AT = 20;
const FIELD = 8;

export interface Runner {
  id: string;
  name: string;
  icon: string | null;
  customImage: string | null;
  uptime: number;
  outages: number;
  ms: number | null;
  place: number;
}

export const parisDay = (offsetDays = 0) =>
  new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString('sv-SE', { timeZone: TZ });

const parisHour = () => Number(new Date().toLocaleString('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }));

async function compute(day: string): Promise<Runner[]> {
  const rows: any[] = (
    await db.raw(
      `select s.id, s.name, s.icon, s.custom_image,
              count(h.*)::int as samples,
              count(h.*) filter (where h.up)::int as up,
              avg(h.ms) filter (where h.up) as ms
         from services s
         join health_samples h on h.service_id = s.id
        where (h.t at time zone ?)::date = ?::date
        group by s.id`,
      [TZ, day],
    )
  ).rows;
  if (!rows.length) return [];

  // Outages: down after up, in time order.
  const outages = new Map<string, number>();
  const samples: any[] = await db('health_samples')
    .select('service_id', 'up')
    .whereRaw('(t at time zone ?)::date = ?::date', [TZ, day])
    .orderBy(['service_id', 't']);
  let prev: any = null;
  for (const s of samples) {
    if (prev && prev.service_id === s.service_id && prev.up && !s.up) outages.set(s.service_id, (outages.get(s.service_id) ?? 0) + 1);
    prev = s;
  }

  const scored = rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      icon: r.icon ?? null,
      customImage: r.custom_image ?? null,
      uptime: r.samples ? r.up / r.samples : 0,
      outages: outages.get(r.id) ?? 0,
      ms: r.ms === null ? null : Math.round(Number(r.ms)),
      place: 0,
    }))
    .sort((a, b) => b.uptime - a.uptime || a.outages - b.outages || (a.ms ?? 9e9) - (b.ms ?? 9e9));

  const opened: any[] = await db('access_logs')
    .select('service_id')
    .count('* as n')
    .where('accessed_at', '>', db.raw(`now() - interval '30 days'`))
    .groupBy('service_id')
    .orderBy('n', 'desc');
  const favourites = new Set(opened.map((o) => o.service_id).filter((id) => scored.some((s) => s.id === id)).slice(0, FIELD));
  // Fill with the others when few links were opened.
  for (const s of scored) if (favourites.size < FIELD) favourites.add(s.id);
  const worst = scored[scored.length - 1];
  const field = scored.filter((s) => favourites.has(s.id));
  if (!field.some((s) => s.id === worst.id)) field.push(worst);
  return field.map((s, i) => ({ ...s, place: i + 1 }));
}

/** A day's result, computed and kept on first request. */
async function resultOf(day: string): Promise<Runner[]> {
  const row = await db('race_results').where({ day }).first();
  if (row) return row.ranking;
  const ranking = await compute(day);
  if (ranking.length) await db('race_results').insert({ day, ranking: JSON.stringify(ranking) }).onConflict('day').ignore();
  return ranking;
}

/** Tonight's race once it's 8 pm, else last night's as a replay. */
export async function tonight() {
  const open = parisHour() >= OPENS_AT;
  const day = open ? parisDay() : parisDay(-1);
  return { day, live: open, opensAt: `${OPENS_AT} h`, runners: await resultOf(day) };
}

/** Last of yesterday's race: today's dunce. */
export async function dunce() {
  const day = parisDay(-1);
  const runners = await resultOf(day);
  const last = runners[runners.length - 1];
  return last ? { serviceId: last.id, name: last.name, day } : null;
}
