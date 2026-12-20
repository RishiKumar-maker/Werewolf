// Host-side controller for one remote human (Phase 11, spec 8.3): events go out to the client, network intents go into the engine.
const strip = (ev) => { const { to, ...rest } = ev; return rest; }; // the recipient is implied by the connection

export function createProxy({ member, send, dispatch, limiter, now = () => Date.now() }) {
  let last = { k: '', t: 0 };
  const reject = (reason, intent) => { // the engine may emit a reject event AND return ok:false: tell the client once
    const k = `${reason}|${intent}`;
    if (k === last.k && now() - last.t < 100) return;
    last = { k, t: now() };
    send({ t: 'reject', reason, intent });
  };
  return {
    id: member.id, name: member.name, kind: 'remote',
    onPublic(ev) { send({ t: 'ev', e: strip(ev) }); },
    onPrivate(ev) { if (ev.type === 'reject') reject(ev.reason, ev.intent && ev.intent.type); else send({ t: 'pev', e: strip(ev) }); },
    update() {},
    receive(intent) { // a validated, cleaned intent from this client; the id comes from the connection, never from the message
      if (!limiter.allow()) { reject('rate', intent.type); return; }
      const r = dispatch(member.id, intent);
      if (r && r.ok === false) reject(r.reason, intent.type);
    },
  };
}
