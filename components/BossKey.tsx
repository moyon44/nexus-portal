import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useShell } from '../lib/shell';
import { isTyping } from '../lib/actions';

/**
 * Boss key (easter egg): Escape twice, quickly, with nothing open, hides the
 * portal behind a dull spreadsheet ("Budget Q4 – version finale (3).xlsx");
 * Escape twice again brings it back. The tab title changes too. Arrow keys
 * and clicks move the selected cell, so it holds up to a glance.
 *
 * Escape already closes things (dialogs, menus, the outages filter, easter
 * eggs, gravity…): a press only counts when none of them is open at that
 * moment, so closing something never starts it.
 */

const WINDOW = 450;
const TITLE = 'Budget Q4 – version finale (3).xlsx - Excel';

/** Something an Escape press is meant for. */
function escapeIsBusy() {
  return !!document.querySelector('[role="dialog"], [role="menu"], [role="toolbar"], [data-egg-running], [data-gravity], [data-flipped]');
}

export const BossKey: React.FC = () => {
  const [on, setOn] = useState(false);
  const { issuesOnly } = useShell();
  const busy = useRef(issuesOnly);
  busy.current = issuesOnly;

  useEffect(() => {
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!on && (isTyping(e.target) || busy.current || escapeIsBusy())) {
        last = 0;
        return;
      }
      const now = Date.now();
      if (now - last < WINDOW) {
        last = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
        setOn(v => !v);
      } else last = now;
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [on]);

  useEffect(() => {
    if (!on) return;
    const before = document.title;
    document.title = TITLE;
    return () => {
      document.title = before;
    };
  }, [on]);

  return on ? createPortal(<Sheet />, document.body) : null;
};

/* ---- The spreadsheet --------------------------------------------------------- */

const COLS = 'ABCDEFGHIJKLMNOP'.split('');
const ROWS = 34;

/** `spill`: long text running over the empty cells on its right, as in Excel. */
type Cell = { v: string | number; f?: string; bold?: boolean; money?: boolean; pct?: boolean; red?: boolean; head?: boolean; spill?: boolean };

const LINES: [string, number, number, number, number][] = [
  ['Fournitures de bureau', 1240, 980, 1315, 3600],
  ['Licences logicielles', 4820, 4820, 4820, 14000],
  ['Hébergement & cloud', 2135, 2210, 2398, 6500],
  ['Déplacements', 3460, 2890, 1720, 9000],
  ['Restauration clients', 860, 1145, 2280, 4000],
  ['Formation', 0, 2400, 1200, 3000],
  ['Prestataires externes', 7800, 7800, 9150, 24000],
  ['Marketing digital', 3200, 4100, 5650, 12000],
  ['Salons & événements', 0, 6500, 0, 6000],
  ['Matériel informatique', 2990, 0, 4370, 8000],
  ['Télécoms', 615, 615, 640, 1900],
  ['Assurances', 1180, 1180, 1180, 3540],
  ['Honoraires comptables', 0, 0, 3600, 3600],
  ['Frais bancaires', 142, 138, 151, 450],
  ['Divers', 310, 95, 488, 900],
];

function buildSheet(): Map<string, Cell> {
  const m = new Map<string, Cell>();
  const set = (c: string, cell: Cell) => m.set(c, cell);
  set('A1', { v: 'Budget prévisionnel – T4 2026', bold: true });
  set('A2', { v: 'Version 3 – à valider en comité' });
  ['Poste', 'Octobre', 'Novembre', 'Décembre', 'Total T4', 'Budget', 'Écart', '% conso.'].forEach((h, i) =>
    set(`${COLS[i]}4`, { v: h, bold: true, head: true }),
  );
  LINES.forEach(([label, o, n, d, budget], i) => {
    const r = 5 + i;
    const total = o + n + d;
    set(`A${r}`, { v: label });
    set(`B${r}`, { v: o, money: true });
    set(`C${r}`, { v: n, money: true });
    set(`D${r}`, { v: d, money: true });
    set(`E${r}`, { v: total, money: true, f: `=SOMME(B${r}:D${r})` });
    set(`F${r}`, { v: budget, money: true });
    set(`G${r}`, { v: budget - total, money: true, f: `=F${r}-E${r}`, red: budget - total < 0 });
    set(`H${r}`, { v: total / budget, pct: true, f: `=E${r}/F${r}` });
  });
  const last = 4 + LINES.length;
  const tr = last + 1;
  const col = (k: 1 | 2 | 3 | 4) => LINES.reduce((acc, l) => acc + l[k], 0);
  const total = col(1) + col(2) + col(3);
  const budget = col(4);
  set(`A${tr}`, { v: 'TOTAL', bold: true });
  set(`B${tr}`, { v: col(1), money: true, bold: true, f: `=SOMME(B5:B${last})` });
  set(`C${tr}`, { v: col(2), money: true, bold: true, f: `=SOMME(C5:C${last})` });
  set(`D${tr}`, { v: col(3), money: true, bold: true, f: `=SOMME(D5:D${last})` });
  set(`E${tr}`, { v: total, money: true, bold: true, f: `=SOMME(E5:E${last})` });
  set(`F${tr}`, { v: budget, money: true, bold: true, f: `=SOMME(F5:F${last})` });
  set(`G${tr}`, { v: budget - total, money: true, bold: true, f: `=F${tr}-E${tr}`, red: budget - total < 0 });
  set(`H${tr}`, { v: total / budget, pct: true, bold: true, f: `=E${tr}/F${tr}` });
  set(`A${tr + 3}`, { v: 'Hypothèses : TVA non récupérable sur restauration, change USD 0,92.', spill: true });
  set(`A${tr + 4}`, { v: 'NB : ventiler les prestataires par projet avant envoi à la DAF.', spill: true });
  set(`J4`, { v: 'Commentaires', bold: true, head: true });
  set(`J11`, { v: 'Renouvellement annuel en déc.' });
  set(`J13`, { v: 'Salon Pro – stand partagé' });
  set(`J14`, { v: '2 portables + 1 écran' });
  return m;
}

const money = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const pct = (n: number) => `${(n * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
const show = (c?: Cell) => (!c ? '' : typeof c.v === 'number' ? (c.pct ? pct(c.v) : c.money ? money(c.v) : String(c.v)) : c.v);

const WIDTH: Record<string, number> = { A: 210, J: 220 };

function Sheet() {
  const cells = useMemo(buildSheet, []);
  const [sel, setSel] = useState({ c: 4, r: 20 });

  // Arrow keys move the selection; nothing else reaches the portal.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const d: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], Enter: [0, 1], Tab: [1, 0] };
      const m = d[e.key];
      if (m) setSel(s => ({ c: Math.max(0, Math.min(COLS.length - 1, s.c + m[0])), r: Math.max(1, Math.min(ROWS, s.r + m[1])) }));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const ref = `${COLS[sel.c]}${sel.r}`;
  const current = cells.get(ref);
  const formula = current?.f ?? (current ? (typeof current.v === 'number' ? String(current.v).replace('.', ',') : current.v) : '');

  const font = { fontFamily: '"Segoe UI", Calibri, Carlito, "Liberation Sans", Arial, sans-serif' };
  const ribbon = ['Fichier', 'Accueil', 'Insertion', 'Mise en page', 'Formules', 'Données', 'Révision', 'Affichage', 'Aide'];
  const tools = ['Coller', 'Couper', 'Copier', '|', 'Calibri', '11', 'G', 'I', 'S', '|', 'Fusionner', 'Format', '|', 'Somme', 'Trier', 'Rechercher'];

  return (
    <div data-boss="" className="fixed inset-0 z-[100] flex select-none flex-col bg-white text-[13px] text-[#222]" style={font}>
      {/* Title bar */}
      <div className="flex h-9 shrink-0 items-center gap-3 bg-[#217346] px-3 text-white">
        <span className="grid size-5 place-items-center rounded-sm bg-white text-[11px] font-bold text-[#217346]">X</span>
        <span className="text-[12px] opacity-90">Enregistrement automatique</span>
        <span className="mx-auto truncate text-[13px]">{TITLE}</span>
        <span className="hidden text-[12px] opacity-90 sm:block">Rechercher</span>
        <span className="flex gap-4 pl-4 text-[14px] opacity-90">
          <span>—</span>
          <span>▢</span>
          <span>✕</span>
        </span>
      </div>
      {/* Ribbon */}
      <div className="flex h-8 shrink-0 items-end gap-5 border-b border-[#d4d4d4] bg-[#f3f3f3] px-3">
        {ribbon.map(t => (
          <span key={t} className={t === 'Accueil' ? 'border-b-2 border-[#217346] pb-1 font-semibold text-[#217346]' : 'pb-1.5 text-[#444]'}>
            {t}
          </span>
        ))}
      </div>
      <div className="flex h-14 shrink-0 items-center gap-2 overflow-hidden border-b border-[#d4d4d4] bg-[#f8f8f8] px-3">
        {tools.map((t, i) =>
          t === '|' ? (
            <span key={i} className="mx-1 h-9 w-px bg-[#d4d4d4]" />
          ) : (
            <span key={i} className="flex h-9 min-w-9 flex-col items-center justify-center rounded px-1.5 text-[11px] text-[#444]">
              <span className="mb-0.5 block size-4 rounded-sm bg-[#c8c8c8]" />
              {t}
            </span>
          ),
        )}
      </div>
      {/* Formula bar */}
      <div className="flex h-7 shrink-0 items-center border-b border-[#d4d4d4] bg-white">
        <span className="flex h-full w-24 items-center border-r border-[#d4d4d4] px-2">{ref}</span>
        <span className="px-3 text-[#666] italic">fx</span>
        <span className="truncate">{formula}</span>
      </div>
      {/* Grid */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <table className="border-collapse" style={{ tableLayout: 'fixed', width: 40 + COLS.reduce((w, c) => w + (WIDTH[c] ?? 104), 0) }}>
          <colgroup>
            <col style={{ width: 40 }} />
            {COLS.map(c => (
              <col key={c} style={{ width: WIDTH[c] ?? 104 }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="h-6 border border-[#d4d4d4] bg-[#f3f3f3]" />
              {COLS.map((c, i) => (
                <th key={c} className={`h-6 border border-[#d4d4d4] font-normal text-[#444] ${i === sel.c ? 'bg-[#d2e8da] text-[#217346]' : 'bg-[#f3f3f3]'}`}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: ROWS }, (_, ri) => {
              const r = ri + 1;
              return (
                <tr key={r}>
                  <td className={`h-[22px] border border-[#d4d4d4] text-center text-[#444] ${r === sel.r ? 'bg-[#d2e8da] text-[#217346]' : 'bg-[#f3f3f3]'}`}>{r}</td>
                  {COLS.map((c, ci) => {
                    const cell = cells.get(`${c}${r}`);
                    const selected = ci === sel.c && r === sel.r;
                    return (
                      <td
                        key={c}
                        onMouseDown={() => setSel({ c: ci, r })}
                        className={[
                          'h-[22px] border border-[#e1e1e1] px-1.5 whitespace-nowrap',
                          cell?.spill ? 'relative z-[1] overflow-visible' : 'overflow-hidden',
                          typeof cell?.v === 'number' ? 'text-right' : '',
                          cell?.bold ? 'font-semibold' : '',
                          cell?.head ? 'bg-[#ddebf7]' : '',
                          cell?.red ? 'text-[#c00000]' : '',
                          selected ? 'outline outline-2 -outline-offset-1 outline-[#217346]' : '',
                        ].join(' ')}
                      >
                        {show(cell)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Sheet tabs and status bar */}
      <div className="flex h-7 shrink-0 items-center gap-1 border-t border-[#d4d4d4] bg-[#f3f3f3] px-2 text-[12px]">
        <span className="px-2 text-[#888]">◀ ▶</span>
        {['Synthèse', 'Q4 détail', 'Hypothèses', 'Feuil1'].map(t => (
          <span key={t} className={t === 'Q4 détail' ? 'border-b-2 border-[#217346] bg-white px-3 py-0.5 font-semibold text-[#217346]' : 'px-3 py-0.5 text-[#444]'}>
            {t}
          </span>
        ))}
        <span className="px-2 text-[#888]">⊕</span>
      </div>
      <div className="flex h-6 shrink-0 items-center justify-between bg-[#217346] px-3 text-[12px] text-white">
        <span>Prêt</span>
        <span className="flex gap-6">
          <span>Accessibilité : vérification conseillée</span>
          <span>100 %</span>
        </span>
      </div>
    </div>
  );
}
