import { useEffect, useState } from 'react';
import { raceApi } from '../api';

/**
 * Today's dunce: last of yesterday's evening race (backend services/race.ts),
 * shared by every tile. Fetched once, then every hour (the day turns).
 */

let dunceId: string | null = null;
let started = false;
const listeners = new Set<() => void>();

const load = () =>
  raceApi
    .dunce()
    .then(d => {
      dunceId = d?.serviceId ?? null;
      listeners.forEach(l => l());
    })
    .catch(() => undefined);

export function useDunce(id: string): boolean {
  const [, force] = useState(0);
  useEffect(() => {
    if (!started) {
      started = true;
      void load();
      window.setInterval(load, 3600_000);
    }
    const l = () => force(n => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return dunceId === id;
}

const SEEN_KEY = 'portail:race-seen';

/** Once a day after 8 pm: has this device been invited to tonight's race? */
export function raceInviteDue(): boolean {
  const paris = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' });
  const [day, time] = paris.split(' ');
  if (Number(time.slice(0, 2)) < 20) return false;
  try {
    if (window.localStorage.getItem(SEEN_KEY) === day) return false;
    window.localStorage.setItem(SEEN_KEY, day);
  } catch {
    return false;
  }
  return true;
}
