import { useSyncExternalStore } from 'react';
import type { RobotTraits } from '../components/nexy/robot';
import type { Needs, PetEvent, PetEventKind, PetMood, PetStage, PetState } from './pet';

/**
 * Nexy, the portal's robot: lib/pet.ts reads the server, this file turns it
 * into what the robot shows and what the page says. The sidebar's <Pet>
 * gathers the data and publishes it here; the home page's overview shows it.
 */

export interface NexyFacts {
  pet: PetState | null;
  mood: PetMood;
  needs: Needs;
  /** A cleanup estimate has arrived (it takes Docker a few seconds). */
  measured: boolean;
}

let facts: NexyFacts | null = null;
const listeners = new Set<() => void>();
export function publishNexy(next: NexyFacts) {
  facts = next;
  listeners.forEach(l => l());
}
export const useNexy = () =>
  useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => facts,
  );

export const NEXY_OPEN = 'portail:nexy-open';
export const openNexy = () => window.dispatchEvent(new Event(NEXY_OPEN, { cancelable: true }));
/** Every robot on screen waves. */
export const NEXY_GREET = 'portail:nexy-greet';
export const greetNexy = () => window.dispatchEvent(new Event(NEXY_GREET));

const TRIM: Record<PetStage, number> = { egg: 0, baby: 1, teen: 2, adult: 3, legend: 4 };
export const STAGE: Record<PetStage, { label: string; matter: string }> = {
  egg: { label: 'Prototype', matter: 'Pas encore démarré' },
  baby: { label: 'Série blanche', matter: 'Finitions blanches' },
  teen: { label: 'Graphite', matter: 'Finitions graphite' },
  adult: { label: 'Argent', matter: 'Finitions aluminium' },
  legend: { label: 'Or', matter: 'Finitions dorées' },
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
type RGB = [number, number, number];
const BLUE: RGB = [0.1, 0.42, 1];
const AMBER: RGB = [1, 0.5, 0.06];
const RED: RGB = [1, 0.13, 0.1];

const busy = (n: Needs) => clamp01((100 - n.energy) / 100);
export const statusOf = (n: Needs): 'ok' | 'warn' | 'err' => (n.down > 0 ? 'err' : n.flapping.length || busy(n) > 0.55 ? 'warn' : 'ok');

/** Every fact shows at once: collar, eyes, chest lights, dust, posture. */
export function traitsOf(needs: Needs, mood: PetMood, stage: PetStage, dark: boolean): RobotTraits {
  const load = busy(needs);
  const status = statusOf(needs);
  const asleep = mood === 'sleeping';
  return {
    light: status === 'err' ? RED : status === 'warn' ? AMBER : BLUE,
    open: asleep ? 0.05 : load > 0.55 ? 0.55 : 1,
    smile: 0,
    worry: status === 'err' ? 1 : needs.flapping.length ? 0.6 : 0,
    droop: asleep ? 0.7 : load * 0.8,
    dust: needs.reclaimGb < 1 ? 0 : clamp01(0.25 + needs.reclaimGb / 16),
    leds: Math.min(5, needs.pending),
    trim: TRIM[stage],
    pace: asleep ? 0.5 : 1,
    screen: needs.watching.some(w => !w.paused) ? 0.8 : 0,
    dark: dark ? 1 : 0,
  };
}

const s = (n: number) => (n > 1 ? 's' : '');
export const go = (gb: number) => `${gb.toLocaleString('fr-FR', { maximumFractionDigits: gb < 10 ? 1 : 0 })} Go`;

/** The one sentence that matters. */
export function headline(n: Needs, total: number): string {
  if (n.down > 0) return n.down === 1 ? 'Un service ne répond pas' : `${n.down} services ne répondent pas`;
  if (n.flapping.length) return n.flapping.length === 1 ? `${n.flapping[0]} est instable` : `${n.flapping.length} services sont instables`;
  if (n.disk > 85) return `Le disque système est plein à ${Math.round(n.disk)} %`;
  if (n.energy < 25) return 'Le serveur est très chargé';
  return total ? 'Tout fonctionne' : 'Chargement…';
}

export interface Reading {
  label: string;
  value: string;
  /** Where to see it on the robot. */
  sign: string;
  tone: 'ok' | 'warn' | 'err';
}
export function readings(n: Needs, up: number, total: number, measured: boolean): Reading[] {
  const lit = Math.min(5, n.pending);
  return [
    {
      label: 'Services',
      value: `${up} sur ${total} en ligne`,
      sign: n.down ? 'Collier rouge' : n.flapping.length ? 'Collier orange' : 'Collier bleu',
      tone: n.down ? 'err' : n.flapping.length ? 'warn' : 'ok',
    },
    {
      label: 'Mises à jour',
      value: n.pending ? `${n.pending} en attente` : 'À jour',
      sign: lit ? `${lit} voyant${s(lit)} sur le torse` : 'Torse éteint',
      tone: n.pending > 4 ? 'warn' : 'ok',
    },
    {
      label: 'À nettoyer',
      value: !measured ? 'Mesure en cours' : n.reclaimGb < 0.1 ? 'Rien' : go(n.reclaimGb),
      sign: n.reclaimGb >= 1 ? 'Coque poussiéreuse' : 'Coque propre',
      tone: n.reclaimGb > 6 ? 'warn' : 'ok',
    },
    {
      label: 'Charge',
      value: n.energy > 75 ? 'Normale' : n.energy > 40 ? 'Soutenue' : 'Élevée',
      sign: n.energy > 45 ? 'Tête droite' : 'Tête basse, yeux mi-clos',
      tone: n.energy < 25 ? 'err' : n.energy <= 60 ? 'warn' : 'ok',
    },
  ];
}

/* ---- The journal, in plain words ------------------------------------------- */

const text = (v: unknown) => (typeof v === 'string' ? v : '');
/** The backend words these as a creature's life; here they are the server's log. */
export function eventLine(e: PetEvent): { title: string; detail: string | null } | null {
  if (e.meta.junior) return null;
  const name = text(e.meta.container) || text(e.meta.service);
  switch (e.kind) {
    case 'meal':
      return { title: `${name || 'Conteneur'} mis à jour`, detail: e.detail };
    case 'indigestion':
      return { title: `Mise à jour de ${name || 'conteneur'} échouée`, detail: e.detail };
    case 'healed':
      return { title: `${name} répond à nouveau`, detail: e.detail };
    case 'bath':
      return { title: e.title.replace(/^.*?:\s*/, 'Nettoyage Docker : '), detail: e.detail };
    case 'movie':
      return { title: e.title.replace(/^A regardé /, 'Lecture de '), detail: e.detail?.replace(/^Avec /, '') ?? null };
    case 'dig':
      return { title: 'Lien restauré', detail: e.detail };
    case 'birth':
      return { title: 'Mise en service', detail: null };
    case 'evolve': {
      const stage = STAGE[text(e.meta.stage) as PetStage];
      return { title: stage ? `Nouvelle finition : ${stage.label.toLowerCase()}` : 'Nouvelle finition', detail: e.detail?.replace('XP', 'points') ?? null };
    }
    case 'badge': {
      const badge = BADGE[text(e.meta.badge)];
      return { title: `Objectif atteint : ${badge?.label ?? e.title.replace(/^.*?:\s*/, '')}`, detail: badge?.how ?? null };
    }
    default:
      return { title: e.title, detail: e.detail };
  }
}

export const EVENT_TONE: Record<PetEventKind, 'ok' | 'warn' | 'err' | 'idle'> = {
  sick: 'err',
  indigestion: 'err',
  healed: 'ok',
  meal: 'ok',
  bath: 'ok',
  dig: 'idle',
  movie: 'idle',
  birth: 'idle',
  evolve: 'warn',
  badge: 'warn',
};

export const BADGE: Record<string, { label: string; how: string }> = {
  first_meal: { label: 'Première mise à jour', how: 'Installer une image Docker' },
  gourmand: { label: '25 mises à jour', how: 'Installées depuis le portail' },
  all_updated: { label: 'Tout à jour', how: 'Aucune image en retard' },
  first_bath: { label: 'Premier nettoyage', how: 'Libérer de la place dans Docker' },
  clean_100: { label: '100 Go nettoyés', how: 'Au total' },
  first_heal: { label: 'Première panne résolue', how: 'Un service revenu en ligne' },
  week_no_outage: { label: '7 jours sans panne', how: 'D’affilée' },
  month_no_outage: { label: '30 jours sans panne', how: 'D’affilée' },
  nextcloud_survivor: { label: 'Nextcloud sauvé', how: 'Remis en route après sa mise à jour ratée' },
  cinephile: { label: '10 films ou épisodes', how: 'Lus sur Jellyfin' },
  cuddly: { label: '100 saluts', how: 'Toucher le robot' },
  legend: { label: 'Finition or', how: 'Le dernier palier' },
};
