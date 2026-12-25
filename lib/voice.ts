import { petReact } from './pet';

/**
 * « Nexy présentateur »: outages and recoveries read out loud with the
 * browser's speech synthesis, news-flash style. Off by default, per device
 * (localStorage). Nexy holds a microphone while it speaks.
 */

const KEY = 'portail:voice';

export function voiceEnabled(): boolean {
  try {
    return window.localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function setVoiceEnabled(on: boolean) {
  try {
    window.localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // This page load only.
  }
  if (on) announce('Bonjour ! Ici Nexy, en direct du serveur. Je vous préviendrai à la moindre panne.');
  else window.speechSynthesis?.cancel();
}

function frenchVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  return voices.find(v => v.lang === 'fr-FR' && /google|natural|online/i.test(v.name)) ?? voices.find(v => v.lang.startsWith('fr')) ?? null;
}

/** Reads a line out loud (when the browser can), Nexy at the mic meanwhile. */
export function announce(text: string) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fr-FR';
  u.rate = 1.05;
  u.pitch = 1.15;
  const voice = frenchVoice();
  if (voice) u.voice = voice;
  u.onstart = () => petReact('present');
  u.onend = () => petReact('present-end');
  synth.speak(u);
}

export const outageFlash = (name: string) => `Flash spécial : ${name} ne répond plus. Je répète : ${name} ne répond plus.`;
export const recoveryFlash = (name: string) => `Fin de l'alerte : ${name} est de retour.`;
