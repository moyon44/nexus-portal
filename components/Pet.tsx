import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useDashboard } from '../store';
import { useShell, dayPart } from '../lib/shell';
import { maintenanceApi, petApi } from '../api';
import { useSystemStats } from '../hooks/useSystemStats';
import { moodOf, needsOf, PET_EVENT, type Needs, type PetLive, type PetMood, type PetStage, type PetState } from '../lib/pet';
import { updateQueue } from '../lib/updates';
import { NEXY_OPEN, STAGE, greetNexy, headline, publishNexy, statusOf, traitsOf } from '../lib/nexy';
import { NexyPanel } from './nexy/NexyPanel';
import { NexyMark } from './nexy/NexyRobot';

/**
 * Nexy, the portal's robot: its visor is the mark in the sidebar, a click
 * opens its sheet (components/nexy). This component gathers what it knows of
 * the server (lib/pet.ts) and publishes it for the home page (lib/nexy.ts).
 *
 * Its finish (white, graphite, silver, gold) comes from the points the
 * backend counts: 10 per hour with everything online (services/pet.ts).
 */

export { petReact } from '../lib/pet';

const days = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
const LIGHT = { ok: undefined, warn: 'var(--color-chart-8)', err: 'var(--color-chart-3)' };

export const Pet: React.FC = () => {
  const { data, updateContainer } = useDashboard();
  const { notify } = useShell();
  const navigate = useNavigate();
  const { stats } = useSystemStats(true);
  const [pet, setPet] = useState<PetState | null>(null);
  const [reclaim, setReclaim] = useState<number | null>(null);
  const [live, setLive] = useState<PetLive | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => petApi.get().then(setPet).catch(() => undefined), []);
  const loadReclaim = useCallback(
    () =>
      maintenanceApi
        .prunePreview()
        .then(p => setReclaim(p.containers.bytes + p.dangling.bytes + p.buildCache.bytes + p.volumes.bytes))
        .catch(() => undefined),
    [],
  );
  const loadLive = useCallback(() => petApi.live().then(setLive).catch(() => undefined), []);
  useEffect(() => {
    load();
    loadReclaim();
    loadLive();
    const a = setInterval(load, 5 * 60_000);
    const b = setInterval(loadReclaim, 30 * 60_000);
    const c = setInterval(loadLive, 20_000);
    return () => {
      clearInterval(a);
      clearInterval(b);
      clearInterval(c);
    };
  }, [load, loadReclaim, loadLive]);

  // It waves when something ends well: an update, a cleanup, a restored link.
  const doneJobs = Object.values(data.updates.jobs).filter(j => j.status === 'done' && j.endedAt).length;
  const seenJobs = React.useRef<number | null>(null);
  useEffect(() => {
    if (seenJobs.current !== null && doneJobs > seenJobs.current) greetNexy();
    seenJobs.current = doneJobs;
  }, [doneJobs]);
  useEffect(() => {
    const on = (e: Event) => {
      const action = (e as CustomEvent<{ action: string }>).detail?.action;
      if (action === 'present-end') return;
      greetNexy();
      if (action === 'bath') loadReclaim();
    };
    window.addEventListener(PET_EVENT, on);
    return () => window.removeEventListener(PET_EVENT, on);
  }, [loadReclaim]);

  const stage: PetStage = pet?.stage ?? 'baby';
  const prevStage = React.useRef<PetStage | null>(null);
  useEffect(() => {
    if (!pet) return;
    if (prevStage.current && prevStage.current !== pet.stage) notify(`${pet.name} : ${STAGE[pet.stage].matter.toLowerCase()}`, 'ok');
    prevStage.current = pet.stage;
  }, [pet?.stage]);

  const needs: Needs = needsOf(data, reclaim, stats?.disk.usage ?? null, stats?.cpu.usage ?? null, live?.watching ?? []);
  const mood: PetMood = moodOf(needs, dayPart() === 'night');

  // The overview on the home page reads the same facts, and opens the sheet.
  const factsKey = JSON.stringify([needs, mood, pet, reclaim !== null]);
  useEffect(() => publishNexy({ pet, mood, needs, measured: reclaim !== null }), [factsKey]);
  useEffect(() => {
    // Two may be mounted (sidebar and phone drawer): the first one answers.
    const on = (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener(NEXY_OPEN, on);
    return () => window.removeEventListener(NEXY_OPEN, on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const touch = async () => {
    greetNexy();
    if (!pet?.petsLeft) return;
    const next = await petApi.pet().catch(() => null);
    if (next) setPet(next);
  };

  // Installs every pending image; a second click confirms, since containers restart.
  const [ask, setAsk] = useState(false);
  const busy = Object.values(data.updates.jobs).some(j => !j.endedAt);
  const update = () => {
    if (!ask) {
      setAsk(true);
      window.setTimeout(() => setAsk(false), 4000);
      return;
    }
    setAsk(false);
    const pending = Object.values(data.updates.containers).filter(c => c.state === 'available' || c.state === 'recreate');
    const queue = updateQueue(pending);
    queue.forEach(c => updateContainer(c.container).catch(err => notify(err instanceof Error ? err.message : 'Mise à jour impossible', 'err')));
    notify(`${queue.length} mise${queue.length > 1 ? 's' : ''} à jour en cours d’installation`, 'info');
  };

  const shown = data.services.filter(s => s.isVisible);
  const up = shown.filter(s => s.status !== 'offline').length;
  const line = headline(needs, shown.length);
  const toggle = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(o => !o);
  };

  return (
    <>
      <span
        role="button"
        tabIndex={0}
        aria-label={`${pet?.name ?? 'Nexy'} : ${line}`}
        title={line}
        onClick={toggle}
        onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && toggle(e)}
        className="nexy-mark"
      >
        <NexyMark face={needs.down ? 'worried' : mood === 'sleeping' ? 'asleep' : 'calm'} light={LIGHT[statusOf(needs)]} />
      </span>
      {open &&
        pet &&
        createPortal(
          <div className="nexy-veil" onClick={() => setOpen(false)}>
            <NexyPanel
              pet={pet}
              needs={needs}
              traits={traitsOf(needs, mood, stage, document.documentElement.classList.contains('dark'))}
              up={up}
              total={shown.length}
              measured={reclaim !== null}
              days={days(pet.bornAt)}
              onRename={name => petApi.rename(name).then(setPet).catch(() => undefined)}
              onTouch={touch}
              onClose={() => setOpen(false)}
              updates={{ busy, ask, run: update }}
              onClean={() => {
                setOpen(false);
                navigate('/systeme', { viewTransition: true });
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
};
