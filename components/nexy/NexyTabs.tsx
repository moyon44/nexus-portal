import React, { useEffect, useState } from 'react';
import { petApi } from '../../api';
import type { PetBadge, PetEvent, PetEventKind, Watching } from '../../lib/pet';
import { BADGE, EVENT_TONE, eventLine } from '../../lib/nexy';
import { DOT } from '../ui/widget';
import { cx } from '../../utils/cx';

/** The robot's sheet: what plays on Jellyfin, the server's journal, its goals. */

const when = (iso: string) => {
  const d = new Date(iso);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  const day = days === 0 ? 'Aujourd’hui' : days === 1 ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return { day: day.charAt(0).toUpperCase() + day.slice(1), time: d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) };
};
const Quiet = ({ children }: { children: React.ReactNode }) => <p className="py-6 text-center text-body-regular text-text-tertiary">{children}</p>;

export function NexyWatching({ watching }: { watching: Watching[] }) {
  if (!watching.length) return null;
  return (
    <ul className="flex flex-col gap-3" aria-label="En ce moment sur Jellyfin">
      {watching.map(w => (
        <li key={`${w.user}${w.itemId}`} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-body-medium text-text-primary">{w.title}</span>
            <span className="shrink-0 text-body-2-regular text-text-tertiary">{w.paused ? 'En pause' : w.user}</span>
          </span>
          {w.subtitle && <span className="truncate text-body-2-regular text-text-secondary">{w.subtitle}</span>}
          {w.progress !== null && (
            <span className="h-1 overflow-hidden rounded-full bg-chart-track" title={`${w.progress} % · ${w.device}`}>
              <span className="nexy-fill block h-full rounded-full" style={{ width: `${w.progress}%` }} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

const FILTERS: { key: string; label: string; kinds: PetEventKind[] | null }[] = [
  { key: 'all', label: 'Tout', kinds: null },
  { key: 'health', label: 'Pannes', kinds: ['sick', 'healed'] },
  { key: 'care', label: 'Entretien', kinds: ['meal', 'indigestion', 'bath', 'dig'] },
  { key: 'tv', label: 'Jellyfin', kinds: ['movie'] },
];

export function NexyJournal() {
  const [events, setEvents] = useState<PetEvent[] | null>(null);
  const [more, setMore] = useState(true);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState(false);

  useEffect(() => {
    petApi
      .journal()
      .then(e => {
        setEvents(e);
        setMore(e.length >= 60);
      })
      .catch(() => setError(true));
  }, []);

  const loadMore = async () => {
    const last = events?.[events.length - 1];
    if (!last) return;
    const next = await petApi.journal(last.id).catch(() => []);
    setEvents(e => [...(e ?? []), ...next]);
    setMore(next.length >= 60);
  };

  if (error) return <Quiet>Journal indisponible</Quiet>;
  if (!events) return <Quiet>Chargement…</Quiet>;

  const kinds = FILTERS.find(f => f.key === filter)?.kinds;
  const shown = events.filter(e => !kinds || kinds.includes(e.kind)).map(e => ({ e, line: eventLine(e) }));
  let lastDay = '';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer le journal">
        {FILTERS.map(f => (
          <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className="nexy-chip">
            {f.label}
          </button>
        ))}
      </div>
      <ol className="flex flex-col">
        {shown.map(({ e, line }) => {
          if (!line) return null;
          const { day, time } = when(e.at);
          const head = day !== lastDay;
          lastDay = day;
          return (
            <React.Fragment key={e.id}>
              {head && <li className="pt-3 pb-1 text-body-2-medium text-text-secondary">{day}</li>}
              <li className="nexy-event">
                <time>{time}</time>
                <span aria-hidden className={cx('mt-[7px] size-1.5 rounded-full', DOT[EVENT_TONE[e.kind] ?? 'idle'])} />
                <span className="min-w-0">
                  <span className="block text-body-regular text-text-primary">{line.title}</span>
                  {line.detail && <span className="block truncate text-body-2-regular text-text-tertiary">{line.detail}</span>}
                </span>
              </li>
            </React.Fragment>
          );
        })}
      </ol>
      {!shown.some(x => x.line) && <Quiet>Rien à signaler ici</Quiet>}
      {more && (
        <button type="button" onClick={loadMore} className="nexy-action self-center">
          Plus ancien
        </button>
      )}
    </div>
  );
}

export function NexyGoals() {
  const [badges, setBadges] = useState<PetBadge[] | null>(null);
  useEffect(() => {
    petApi.badges().then(setBadges).catch(() => setBadges([]));
  }, []);
  if (!badges) return <Quiet>Chargement…</Quiet>;
  const got = badges.filter(b => b.unlockedAt).length;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-body-2-regular text-text-tertiary">
        {got} sur {badges.length} atteints
      </p>
      <ul className="nexy-goals">
        {[...badges]
          .sort((a, b) => Number(!!b.unlockedAt) - Number(!!a.unlockedAt))
          .map(b => {
            const pct = b.progress ? Math.min(100, (b.progress.value / b.progress.goal) * 100) : 0;
            return (
              <li key={b.key} data-done={b.unlockedAt ? true : undefined}>
                <span className="min-w-0">
                  <strong>{BADGE[b.key]?.label ?? b.label}</strong>
                  <span>{BADGE[b.key]?.how ?? b.description}</span>
                </span>
                {b.unlockedAt ? (
                  <time>{new Date(b.unlockedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time>
                ) : (
                  b.progress && (
                    <span className="nexy-meter" title={`${b.progress.value} sur ${b.progress.goal}`}>
                      <span className="nexy-fill" style={{ width: `${pct}%` }} />
                    </span>
                  )
                )}
              </li>
            );
          })}
      </ul>
    </div>
  );
}
