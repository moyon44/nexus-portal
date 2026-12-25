import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDashboard } from '../store';
import { useShell } from '../lib/shell';
import { useSystemStats } from '../hooks/useSystemStats';
import { haApi, weatherApi } from '../api';
import type { HaBarItem } from '../types';
import { formatValue, isNumber } from '../lib/ha';
import { withViewTransition } from '../lib/actions';
import { go, headline, openNexy, traitsOf, useNexy } from '../lib/nexy';
import { needsOf } from '../lib/pet';
import { NexyRobot } from './nexy/NexyRobot';
import { AddMenu } from './AddMenu';
import { ViewSwitcher, WeatherIcon, greeting, useClock } from './StatusBar';
import { usageTone } from './ui/widget';
import { LinkIcon } from './LinkIcon';

/**
 * Top of the home page in the sober style (StatusBar elsewhere): a stage
 * with one sentence on the state of things, what is down by name, what is
 * waiting, and Nexy beside it; under them, a strip of four readings.
 */

function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 100;
  const h = 32;
  // On a fixed scale: 0 to 100 %, so a calm line looks calm.
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 1 - (Math.min(100, v) / 100) * (h - 2)).toFixed(1)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="ov-trend" aria-hidden>
      <polygon points={`0,${h} ${pts.join(' ')} ${w},${h}`} />
      <polyline points={pts.join(' ')} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Reading({ label, value, unit, hint, tone, children }: { label: string; value: React.ReactNode; unit: string; hint: string; tone?: string; children?: React.ReactNode }) {
  return (
    <div className="ov-reading" data-tone={tone}>
      <dt>{label}</dt>
      <dd>
        <span>
          {value}
          <small>{unit}</small>
        </span>
        {children}
      </dd>
      <p>{hint}</p>
    </div>
  );
}

const thin = (list: number[], n: number) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * (list.length - 1)) / (n - 1))]));
const gb = (bytes: number) => Math.round(bytes / 1024 ** 3);

export const Overview: React.FC = () => {
  const { data } = useDashboard();
  const { theme } = data;
  const { issuesOnly, setIssuesOnly, openDetails } = useShell();
  const navigate = useNavigate();
  const now = useClock();
  const { stats } = useSystemStats(theme.showSystemStats !== false);
  const nexy = useNexy();

  const [home, setHome] = useState<HaBarItem[] | null>(null);
  const [weather, setWeather] = useState<{ temp: number; icon: string; city: string; descriptionFr?: string } | null>(null);
  useEffect(() => {
    if (!theme.showWeather) return;
    const load = () => {
      haApi.statusbar().then(setHome).catch(() => setHome([]));
      weatherApi.get().then(setWeather).catch(() => setWeather(null));
    };
    load();
    const t = setInterval(() => !document.hidden && load(), 5 * 60_000);
    return () => clearInterval(t);
  }, [theme.showWeather, theme.weatherCity]);

  const visible = data.services.filter(s => s.isVisible);
  const down = visible.filter(s => s.status === 'offline');
  const needs = nexy?.needs ?? needsOf(data, null, stats?.disk.usage ?? null, stats?.cpu.usage ?? null);
  const pet = nexy?.pet ?? null;
  const dark = document.documentElement.classList.contains('dark');
  const line = headline(needs, visible.length);

  const history = stats?.history ?? [];
  const outside = home?.find(e => e.domain === 'weather');
  const degrees = outside && isNumber(outside.state) ? Math.round(Number(outside.state)) : weather ? Math.round(weather.temp) : null;
  const icon = outside?.icon ?? weather?.icon;
  // A sensor that doesn't answer says nothing useful here.
  const inside = (home ?? []).filter(e => e.domain !== 'weather' && !/^(unavailable|unknown)$/i.test(e.state));

  return (
    <header className="ov relative z-30">
      <div className="ov-top">
        <p>
          {greeting()}
          {theme.userName?.trim() ? ` ${theme.userName.trim()}` : ''}
          <span className="first-letter:uppercase">{now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          {theme.showClock && <time dateTime={now.toISOString()}>{now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>}
          {degrees !== null && (
            <span className="inline-flex items-center gap-1.5" title={outside?.condition ?? weather?.descriptionFr}>
              <WeatherIcon code={icon ?? undefined} className="size-4" />
              {degrees}° dehors
            </span>
          )}
          {inside.map(e => (
            <span key={e.id} title={e.name}>
              {formatValue(e)}
            </span>
          ))}
        </p>
        <div className="ml-auto flex items-center gap-2">
          <ViewSwitcher />
          <AddMenu />
        </div>
      </div>

      <div className="ov-stage">
        <div className="ov-say">
          <h1>{line}</h1>
          {down.length > 0 ? (
            <ul className="ov-down" aria-label="Services hors ligne">
              {down.slice(0, 6).map(s => (
                <li key={s.id}>
                  <button type="button" onClick={() => openDetails(s)}>
                    <LinkIcon service={s} size={16} />
                    {s.name}
                  </button>
                </li>
              ))}
              {(down.length > 1 || issuesOnly) && (
                <li>
                  <button type="button" className="is-link" aria-pressed={issuesOnly} onClick={() => withViewTransition(() => setIssuesOnly(!issuesOnly))}>
                    {issuesOnly ? 'Tout afficher' : 'Les isoler'}
                  </button>
                </li>
              )}
            </ul>
          ) : (
            visible.length > 0 && <p className="ov-calm">Les {visible.length} services répondent.</p>
          )}
          {(needs.pending > 0 || needs.reclaimGb >= 1) && (
            <div className="ov-do">
              {needs.pending > 0 && (
                <button type="button" className="nexy-action is-main" onClick={openNexy}>
                  {needs.pending} mise{needs.pending > 1 ? 's' : ''} à jour à installer
                </button>
              )}
              {needs.reclaimGb >= 1 && (
                <button type="button" className="nexy-action" onClick={() => navigate('/systeme', { viewTransition: true })}>
                  Libérer {go(needs.reclaimGb)}
                </button>
              )}
            </div>
          )}
        </div>
        <button type="button" className="ov-nexy" onClick={openNexy} aria-label={`Ouvrir la fiche de ${pet?.name ?? 'Nexy'}`}>
          {nexy && <NexyRobot traits={traitsOf(needs, nexy.mood, pet?.stage ?? 'baby', dark)} className="size-full" zoom={1.16} label={line} />}
        </button>

        <dl className="ov-strip">
          <Reading label="Services" value={visible.length - down.length} unit={` / ${visible.length}`} hint={down.length ? `${down.length} hors ligne` : 'Tous en ligne'} tone={down.length ? 'err' : 'ok'}>
            <span className="ov-ticks" aria-hidden>
              {visible.map(s => (
                <span key={s.id} data-down={s.status === 'offline' || undefined} />
              ))}
            </span>
          </Reading>
          {theme.showSystemStats !== false && stats && (
            <>
              <Reading label="Processeur" value={Math.round(stats.cpu.usage)} unit=" %" hint={`${stats.cpu.count} cœurs, sur une heure`} tone={usageTone(stats.cpu.usage)}>
                <Trend values={thin(history.map(h => h.cpu), 60)} />
              </Reading>
              <Reading label="Mémoire" value={Math.round(stats.memory.usage)} unit=" %" hint={`${gb(stats.memory.used)} sur ${gb(stats.memory.total)} Go`} tone={usageTone(stats.memory.usage)}>
                <Trend values={thin(history.map(h => h.ram), 60)} />
              </Reading>
              <Reading label="Disque" value={Math.round(stats.disk.usage)} unit=" %" hint={`${gb(stats.disk.free)} Go libres`} tone={usageTone(stats.disk.usage)}>
                <span className="ov-bar" aria-hidden>
                  <span style={{ width: `${stats.disk.usage}%` }} />
                </span>
              </Reading>
            </>
          )}
        </dl>
      </div>
    </header>
  );
};
