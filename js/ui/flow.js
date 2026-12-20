// Select, then confirm (6.2): an action that needs a target is "armed", the player picks a seat, Confirm runs it, Cancel clears it.
import { S } from '../data/strings.js';

export function createFlow({ ctl, getDefault, toast }) {
  const subs = new Set();
  const picking = ctl.picking;
  let armed = null;
  let live = true;
  const emit = () => subs.forEach((f) => f());
  const limit = (slots) => { try { picking.setSelectable(slots); } catch (e) { /* every seat stays selectable */ } };

  function onConfirm(arg) {
    if (!live) return;
    const slot = typeof arg === 'number' ? arg : arg && arg.slot;
    if (!Number.isInteger(slot)) return;
    const desc = armed || getDefault();
    if (!desc) return;
    if (desc.targets && !desc.targets.includes(slot)) { toast(S.ui.badTarget); return; }
    armed = null;
    limit(null);
    emit();
    desc.run(slot);
  }
  picking.on('confirm', onConfirm);
  picking.on('cancel', () => { if (live && armed) { armed = null; limit(null); emit(); } });

  return {
    get armed() { return armed; },
    get pending() { const p = picking.state && picking.state.pending; return Number.isInteger(p) ? p : null; },
    arm(desc) { // the picked seat must be one of desc.targets
      picking.cancel();
      armed = desc;
      limit(desc.targets);
      emit();
    },
    cancel() { armed = null; limit(null); picking.cancel(); emit(); },
    select(slot) { // a player chip on the tablet or the strip: same as tapping the avatar
      if (!picking.has(slot)) return;
      if (ctl.rig && ctl.rig.snapTo) ctl.rig.snapTo(slot);
      if (picking.select(slot) && picking.setFocus) picking.setFocus(slot);
      emit();
    },
    confirm() { // the picking store runs 'confirm' (and clears the ring) when a seat is pending
      const had = Number.isInteger(picking.state && picking.state.pending);
      picking.confirm();
      if (!had) toast(S.ui.pickFirst);
    },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    dispose() { live = false; subs.clear(); limit(null); },
  };
}
