import React, { useEffect, useRef, useState } from 'react';
import { RobotEngine, type RobotTraits } from './robot';
import { NEXY_GREET } from '../../lib/nexy';
import { LITE_EVENT, liteEnabled } from '../../lib/lite';
import { reducedMotion } from '../../lib/motion';
import { cx } from '../../utils/cx';

/** The full hello is for the first time it shows; afterwards, a glance is enough. */
let met = false;
/** Those on screen; only the last one shown moves (the sheet over the home page). */
const shown: (() => void)[] = [];
/** Tab hidden for this long: it says hello again. */
const AWAY = 3 * 60_000;

/**
 * The live robot. It follows the pointer anywhere on the page, likes being
 * stroked, reacts to clicks and to what happens on the server, and keeps
 * itself busy in between (motion.ts). Off screen it stops. It draws fewer
 * pixels and frames on machines that can't keep up and in lite mode, and
 * only breathes, blinks and looks when the system asks for reduced motion.
 */
export const NexyRobot: React.FC<{ traits: RobotTraits; className?: string; zoom?: number; label: string }> = ({ traits, className, zoom = 0.96, label }) => {
  const box = useRef<HTMLDivElement>(null);
  const engine = useRef<RobotEngine | null>(null);
  const latest = useRef(traits);
  latest.current = traits;
  const [state, setState] = useState<'wait' | 'on' | 'failed'>('wait');

  useEffect(() => {
    // A canvas of its own each time: a disposed one can't get a context back.
    const el = document.createElement('canvas');
    el.style.cssText = 'display:block;width:100%;height:100%';
    box.current!.append(el);
    let bot: RobotEngine;
    const hello = () => {
      if (engine.current !== bot || latest.current.open < 0.2) return;
      bot.rig.play('boot');
      if (!met) bot.rig.play('hello', false);
      met = true;
    };
    try {
      bot = new RobotEngine(el, latest.current, {
        zoom,
        onReady: () => {
          setState('on');
          // May come before the constructor returns.
          queueMicrotask(hello);
        },
        onFail: () => setState('failed'),
      });
    } catch {
      el.remove();
      setState('failed');
      return;
    }
    engine.current = bot;

    // Pixels per CSS pixel. It starts modest, so that loading the page stays
    // smooth, and goes to 2 (its anti-aliasing) once the page proves quick.
    let scale = 1.4;
    let slowed = 0;
    let quick = 0;
    const fit = () => {
      el.width = Math.max(1, Math.round(el.clientWidth * scale));
      el.height = Math.max(1, Math.round(el.clientHeight * scale));
      const r = el.getBoundingClientRect();
      const wide = window.innerWidth >= 720;
      bot.rig.side = wide ? (r.left + r.width / 2 > window.innerWidth / 2 ? -1 : 1) : 0;
      bot.draw();
    };
    const budget = () => {
      const lite = liteEnabled();
      bot.fps = slowed > 3 ? [12, 20] : lite || slowed ? [24, 30] : [30, quick >= 3 ? 60 : 30];
      const most = lite ? 1 : 2;
      if (scale > most) {
        scale = most;
        fit();
      }
    };
    bot.onPace = ms => {
      if (ms > 25) {
        slowed += 1;
        quick = 0;
        // First fewer frames, then fewer pixels.
        if (slowed > 1 && scale > 0.6) {
          scale = Math.max(0.6, scale * 0.78);
          fit();
        }
        budget();
      } else if (!slowed && !liteEnabled() && quick < 3 && ++quick === 3) {
        scale = 2;
        fit();
        budget();
      }
    };
    const size = new ResizeObserver(fit);
    size.observe(el);

    let seen = true;
    const live = () => {
      bot.rig.gentle = reducedMotion();
      budget();
      if (seen && shown.at(-1) === live) bot.start();
      else bot.stop();
    };
    shown.push(live);
    shown.at(-2)?.();
    const view = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      live();
    });
    view.observe(el);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    motion.addEventListener('change', live);

    const onMove = (e: PointerEvent) => {
      if (!seen) return;
      const r = el.getBoundingClientRect();
      // From its visor, a little above the middle of the picture.
      const dx = e.clientX - r.left - r.width / 2;
      const dy = e.clientY - r.top - r.height * 0.34;
      const reach = Math.min(r.width, r.height);
      const far = Math.hypot(dx, dy) / reach;
      bot.rig.look(dx / Math.max(reach * 0.7, window.innerWidth * 0.36), -dy / Math.max(reach * 0.7, window.innerHeight * 0.5), far < 0.3 ? 1 : Math.max(0, 1.15 - far * 0.65));
    };
    const greet = () => shown.at(-1) === live && bot.rig.poke();
    let left = 0;
    const onTab = () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > AWAY && latest.current.open > 0.2) bot.rig.play('hello');
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    window.addEventListener(NEXY_GREET, greet);
    window.addEventListener(LITE_EVENT, live);
    document.addEventListener('visibilitychange', onTab);
    return () => {
      shown.splice(shown.indexOf(live), 1);
      shown.at(-1)?.();
      size.disconnect();
      view.disconnect();
      motion.removeEventListener('change', live);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      window.removeEventListener(NEXY_GREET, greet);
      window.removeEventListener(LITE_EVENT, live);
      document.removeEventListener('visibilitychange', onTab);
      bot.dispose();
      el.remove();
      engine.current = null;
    };
  }, [zoom]);

  const key = JSON.stringify(traits);
  useEffect(() => engine.current?.set(latest.current), [key]);

  if (state === 'failed')
    return (
      <span role="img" aria-label={label} className={cx('grid place-items-center', className)}>
        <NexyMark face={traits.open < 0.2 ? 'asleep' : traits.worry ? 'worried' : 'calm'} size={96} />
      </span>
    );
  return <div ref={box} role="img" aria-label={label} className={cx('nexy-robot', className)} data-on={state === 'on' || undefined} />;
};

export type NexyFace = 'calm' | 'worried' | 'asleep';

/** Its visor as a mark: sidebar, notifications, and where WebGL is missing. */
export const NexyMark: React.FC<{ face?: NexyFace; size?: number; light?: string }> = ({ face = 'calm', size = 32, light }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="nexy-mark-svg">
    <rect x="1" y="4" width="30" height="24" rx="11.5" className="nexy-mark-shell" />
    <rect x="4" y="7" width="24" height="18" rx="8.8" fill="#0c0f14" />
    <g fill="#cdebff">
      {face === 'asleep' ? (
        <>
          <rect x="9" y="15.3" width="5" height="1.6" rx="0.8" />
          <rect x="18" y="15.3" width="5" height="1.6" rx="0.8" />
        </>
      ) : (
        <>
          <rect x="10" y="12.2" width="3.2" height="7.6" rx="1.6" transform={face === 'worried' ? 'rotate(14 11.6 16)' : undefined} />
          <rect x="18.8" y="12.2" width="3.2" height="7.6" rx="1.6" transform={face === 'worried' ? 'rotate(-14 20.4 16)' : undefined} />
        </>
      )}
    </g>
    {light && <circle cx="27" cy="6.6" r="4" fill={light} className="nexy-mark-light" />}
  </svg>
);
