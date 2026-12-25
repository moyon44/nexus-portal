import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiCloseLine } from '@remixicon/react';
import { raceApi, type RaceRunner } from '../api';
import { LinkIcon } from './LinkIcon';
import { Kbd } from './ui/badge';

/**
 * The evening horse race (backend services/race.ts): from 8 pm the day's
 * health decides the order — uptime, then outages, then response time — and
 * the last one wears a dunce cap on its tile tomorrow. Before 8 pm it shows
 * last night's race as a replay. Opened from the Island invitation or Ctrl K.
 */

const EVENT = 'portail:race';
export function openRace() {
  window.dispatchEvent(new Event(EVENT));
}

const RUN_MS = 9000;
const LANE = 52;

/** A small deterministic random per runner, so the race wiggles but ends as decided. */
const seeded = (seed: number) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

function commentary(order: RaceRunner[], t: number, last: RaceRunner): string {
  const [first, second] = order;
  if (t < 0.08) return 'Et ils sont partis !';
  if (t < 0.3) return `${first.name} prend un départ canon !`;
  if (t < 0.5) return `${first.name} mène, ${second?.name ?? 'personne'} s’accroche…`;
  if (t < 0.7) return `${last.name} traîne la patte au fond du peloton…`;
  if (t < 0.92) return `Dernière ligne droite ! ${first.name} est intenable !`;
  return 'Photo finish !';
}

export const HorseRace: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [race, setRace] = useState<Awaited<ReturnType<typeof raceApi.tonight>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [t, setT] = useState(0);
  const [done, setDone] = useState(false);
  const raf = useRef(0);

  useEffect(() => {
    const on = () => {
      setOpen(true);
      setRace(null);
      setError(null);
      setDone(false);
      setT(0);
      raceApi
        .tonight()
        .then(setRace)
        .catch(e => setError(e.message));
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  // The clock of the race.
  useEffect(() => {
    if (!race?.runners.length) return;
    const start = performance.now() + 900;
    const tick = (now: number) => {
      const v = Math.max(0, Math.min(1, (now - start) / RUN_MS));
      setT(v);
      if (v < 1) raf.current = requestAnimationFrame(tick);
      else setDone(true);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [race]);

  if (!open) return null;
  const runners = race?.runners ?? [];
  const n = runners.length;
  const last = runners[n - 1];

  // Position of a runner at time t: its finish time comes from its place,
  // with a wiggle that never changes who wins.
  const progress = (r: RaceRunner) => {
    const finish = 0.78 + ((r.place - 1) / Math.max(1, n - 1)) * 0.2;
    const rnd = seeded(r.place * 7919 + r.name.length);
    const wiggle = Math.sin(t * Math.PI * (2 + rnd() * 3) + rnd() * 6) * 0.035 * Math.sin(Math.min(1, t / finish) * Math.PI);
    return Math.max(0, Math.min(1, t / finish + wiggle));
  };
  const order = [...runners].sort((a, b) => progress(b) - progress(a));

  return createPortal(
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/55 px-4" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-label="Course du soir"
        onClick={e => e.stopPropagation()}
        className="animate-dialog-in flex max-h-[92vh] w-full max-w-4xl flex-col gap-4 overflow-y-auto rounded-3xl border border-border-button-default bg-background-secondary-default p-5 shadow-waitlist"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-title-3-semibold text-text-primary">🏇 La course du soir</h2>
            <p className="text-body-2-regular text-text-tertiary">
              {race
                ? race.live
                  ? `En direct · la santé du jour décide : disponibilité, puis pannes, puis rapidité`
                  : `Rediffusion d’hier · la course de ce soir part à ${race.opensAt}`
                : 'Les chevaux entrent dans les stalles…'}
            </p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="grid size-8 cursor-pointer place-items-center rounded-lg text-text-tertiary hover:bg-background-tertiary-default">
            <RiCloseLine className="size-5" />
          </button>
        </div>

        {error && <p className="text-body-2-regular text-text-error-primary">{error}</p>}
        {race && !n && <p className="text-body-2-regular text-text-tertiary">Pas assez de mesures pour faire courir les services.</p>}

        {n > 0 && (
          <>
            <p className="race-mic min-h-6 text-center text-headline-medium text-text-primary">🎙️ {done ? `${runners[0].name} gagne la course !` : commentary(order, t, last)}</p>
            <div className="race-track relative overflow-hidden rounded-2xl" style={{ height: n * LANE + 16 }}>
              <div className="race-finish" />
              {runners.map((r, i) => {
                const p = progress(r);
                return (
                  <div key={r.id} className="absolute inset-x-0" style={{ top: 8 + i * LANE, height: LANE }}>
                    <span className="absolute top-1/2 left-3 -translate-y-1/2 text-caption-1-medium text-white/80 tabular-nums">{i + 1}</span>
                    <div
                      className="race-horse absolute top-1/2 flex -translate-y-1/2 items-center"
                      style={{ left: `calc(28px + (100% - 150px) * ${p})`, animationPlayState: done || t === 0 ? 'paused' : 'running' }}
                    >
                      <span className="race-jockey grid size-7 place-items-center rounded-full bg-white shadow">
                        <LinkIcon service={{ name: r.name, icon: r.icon ?? undefined, customImage: r.customImage ?? undefined }} size={18} />
                      </span>
                      <span className="text-[34px] leading-none" style={{ transform: 'scaleX(-1)' }} aria-hidden>
                        🐎
                      </span>
                      <span className="ml-1 max-w-28 truncate rounded-md bg-black/35 px-1.5 text-caption-1-medium text-white">{r.name}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {done && (
              <div className="animate-dialog-in grid gap-4 md:grid-cols-[1fr_1.4fr]">
                <div className="flex items-end justify-center gap-2 pt-2">
                  {[runners[1], runners[0], runners[2]].map((r, i) =>
                    r ? (
                      <div key={r.id} className="flex flex-col items-center gap-1">
                        <span className="text-2xl">{['🥈', '🥇', '🥉'][i]}</span>
                        <span className="grid size-10 place-items-center rounded-xl bg-background-tertiary-default">
                          <LinkIcon service={{ name: r.name, icon: r.icon ?? undefined, customImage: r.customImage ?? undefined }} size={24} />
                        </span>
                        <span className="max-w-24 truncate text-caption-1-medium text-text-secondary">{r.name}</span>
                        <span className="w-20 rounded-t-lg bg-accent-400/30" style={{ height: [44, 64, 30][i] }} />
                      </div>
                    ) : null,
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <p className="rounded-2xl bg-background-tertiary-default px-3 py-2 text-body-2-regular text-text-primary">
                    🫏 <b>{last.name}</b> finit dernier : {race!.live ? 'bonnet d’âne demain sur sa tuile.' : 'il porte le bonnet d’âne aujourd’hui.'}
                  </p>
                  <table className="w-full text-body-2-regular">
                    <tbody>
                      {runners.map(r => (
                        <tr key={r.id} className="border-b border-border-button-default last:border-0">
                          <td className="py-1 pr-2 text-text-tertiary tabular-nums">{r.place}</td>
                          <td className="py-1 pr-2 text-text-primary">{r.name}</td>
                          <td className="py-1 pr-2 text-right text-text-secondary tabular-nums">{(r.uptime * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %</td>
                          <td className="py-1 pr-2 text-right text-text-tertiary tabular-nums">
                            {r.outages} panne{r.outages > 1 ? 's' : ''}
                          </td>
                          <td className="py-1 text-right text-text-tertiary tabular-nums">{r.ms ?? '–'} ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
        <p className="text-center text-caption-1-regular text-text-tertiary">
          <Kbd>Échap</Kbd> pour quitter l’hippodrome
        </p>
      </div>
    </div>,
    document.body,
  );
};
