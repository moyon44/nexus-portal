import React, { useState } from 'react';
import { RiCloseLine } from '@remixicon/react';
import type { Needs, PetState } from '../../lib/pet';
import { STAGE, headline, readings } from '../../lib/nexy';
import { SegmentedControl } from '../ui/segmented-control';
import type { RobotTraits } from './robot';
import { NexyRobot } from './NexyRobot';
import { NexyGoals, NexyJournal, NexyWatching } from './NexyTabs';

type Tab = 'etat' | 'journal' | 'objectifs';
const TONE = { ok: 'var(--color-text-tertiary)', warn: 'var(--color-status-yellow-text)', err: 'var(--color-status-rose-text)' };

/**
 * Nexy's sheet: the robot, large; what it says; and for each reading, where
 * to see it on the robot.
 */
export const NexyPanel: React.FC<{
  pet: PetState;
  needs: Needs;
  traits: RobotTraits;
  up: number;
  total: number;
  measured: boolean;
  days: number;
  onRename: (name: string) => void;
  onTouch: () => void;
  onClose: () => void;
  updates: { busy: boolean; ask: boolean; run: () => void };
  onClean: () => void;
}> = ({ pet, needs, traits, up, total, measured, days, onRename, onTouch, onClose, updates, onClean }) => {
  const [tab, setTab] = useState<Tab>('etat');
  const n = needs.pending;
  return (
    <div role="dialog" aria-label={pet.name} onClick={e => e.stopPropagation()} className="nexy-panel animate-dialog-in">
      <button type="button" onClick={onClose} aria-label="Fermer" className="nexy-close">
        <RiCloseLine className="size-5" aria-hidden />
      </button>
      <button type="button" className="nexy-stage" onClick={onTouch} aria-label={`Saluer ${pet.name}`}>
        <NexyRobot traits={traits} className="size-full" zoom={1.12} label={`${pet.name} : ${headline(needs, total)}`} />
      </button>

      <div className="nexy-sheet">
        <div>
          <input
            key={pet.name}
            defaultValue={pet.name}
            maxLength={32}
            aria-label="Nom"
            className="nexy-name"
            onBlur={e => e.target.value.trim() && e.target.value !== pet.name && onRename(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          <p className="text-body-regular text-text-secondary">{headline(needs, total)}</p>
        </div>

        <SegmentedControl<Tab>
          label={pet.name}
          value={tab}
          onChange={setTab}
          options={[
            { key: 'etat', label: 'État' },
            { key: 'journal', label: 'Journal' },
            { key: 'objectifs', label: 'Objectifs' },
          ]}
          className="w-full [&>*]:flex-1"
        />

        <div className="nexy-scroll" key={tab}>
        {tab === 'etat' && (
          <>
            <NexyWatching watching={needs.watching} />
            <dl className="nexy-readings">
              {readings(needs, up, total, measured).map(r => (
                <div key={r.label}>
                  <dt>{r.label}</dt>
                  <dd>
                    <strong style={r.tone === 'ok' ? undefined : { color: TONE[r.tone] }}>{r.value}</strong>
                    <span>{r.sign}</span>
                  </dd>
                </div>
              ))}
              <div>
                <dt>Sans panne</dt>
                <dd>
                  <strong>{pet.streakHours} h</strong>
                  <span>Record : {pet.bestStreakHours} h</span>
                </dd>
              </div>
              <div>
                <dt>En service</dt>
                <dd>
                  <strong>
                    {days} jour{days > 1 ? 's' : ''}
                  </strong>
                  <span>{STAGE[pet.stage].matter}</span>
                </dd>
              </div>
            </dl>
            {(n > 0 || needs.reclaimGb >= 1) && (
              <div className="flex flex-wrap gap-2">
                {n > 0 && (
                  <button type="button" className="nexy-action is-main" disabled={updates.busy} onClick={updates.run}>
                    {updates.busy ? 'Installation en cours…' : updates.ask ? `Confirmer : ${n} conteneur${n > 1 ? 's' : ''} redémarre${n > 1 ? 'nt' : ''}` : `Installer ${n > 1 ? `les ${n} mises à jour` : 'la mise à jour'}`}
                  </button>
                )}
                {needs.reclaimGb >= 1 && (
                  <button type="button" className="nexy-action" onClick={onClean}>
                    Nettoyer Docker
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {tab === 'journal' && <NexyJournal />}
        {tab === 'objectifs' && <NexyGoals />}
        </div>
      </div>
    </div>
  );
};
