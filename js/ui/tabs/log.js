// Log tab: the public story of the game so far plus your private news, newest at the bottom.
import { S } from '../../data/strings.js';
import { h } from '../h.js';
import { cached, note } from './shared.js';

export function mountLog(ctx) {
  const { pv } = ctx;
  const el = h('div', { class: 'tab-body tlog' });
  const dbg = () => (window.__game ? S.ui.debugState.replace('{keys}', Object.keys(pv.state.private || {}).join(',')).replace('{allowed}', JSON.stringify(pv.allowed())) : '');
  const build = cached(el, () => `${pv.lines.length}|${dbg()}`, (e) => {
    if (!pv.lines.length) e.append(note(S.ui.logEmpty));
    pv.lines.forEach((l) => e.append(h('p', { class: `ll ll-${l.kind}`, text: l.text })));
    if (dbg()) e.append(note(dbg())); // debug=1 only: what the engine really sent, to spot a mismatch fast
    e.scrollTop = e.scrollHeight;
  });
  return { el, update: build };
}
