// Wire protocol (Phase 11): message shapes, validation of everything a client sends, sanitizing, room codes, tokens, rate limit.
// Messages are JSON envelopes { t: type, ... }.  client -> host: hello {v,name,token}, intent {i}, ping {ts}, ready {r} (lobby only).
// host -> client: welcome {you,lobby}, lobby {lobby}, snap {pub,priv}, ev {e}, pev {e}, pong {ts,hostNow}, reject {reason,intent?}, kick {reason}.
import { NET } from './config.js';

const CLIENT_TYPES = Object.freeze(['hello', 'intent', 'ping', 'ready']);
export const INTENTS = Object.freeze(['ready', 'readyToAccuse', 'night', 'sign', 'phrase', 'text', 'ghost', 'accuse', 'agree', 'vote', 'shoot', 'endDefense']); // never 'start': that is a host action

const CONTROL = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
export const cleanName = (v, fallback = 'Player') => String(v ?? '').replace(CONTROL, '').replace(/\s+/g, ' ').trim().slice(0, NET.NAME_MAX) || fallback;
export const cleanText = (v, max = 80) => String(v ?? '').replace(CONTROL, '').replace(/\s+/g, ' ').trim().slice(0, max);

export function makeCode(rand = Math.random) { return Array.from({ length: NET.CODE_LENGTH }, () => NET.ALPHABET[Math.floor(rand() * NET.ALPHABET.length)]).join(''); }
export const normalizeCode = (s) => String(s ?? '').toUpperCase().split('').filter((c) => NET.ALPHABET.includes(c)).join('').slice(0, NET.CODE_LENGTH);
export const isCode = (s) => typeof s === 'string' && s.length === NET.CODE_LENGTH && [...s].every((c) => NET.ALPHABET.includes(c)); // canonical form: upper case only
export const peerIdFor = (code) => NET.PEER_PREFIX + code;
export function makeToken() {
  const a = new Uint8Array(12);
  (globalThis.crypto && globalThis.crypto.getRandomValues ? globalThis.crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }));
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

const str = (v, max) => typeof v === 'string' && v.length <= max;
export function cleanIntent(i) { // a clean copy with only the known fields, or null: nothing else ever reaches the engine
  if (!i || typeof i !== 'object' || !INTENTS.includes(i.type)) return null;
  const o = { type: i.type };
  if ('target' in i) { if (i.target === null || str(i.target, 64)) o.target = i.target; else return null; }
  if ('power' in i) { if (str(i.power, 16)) o.power = i.power; else return null; }
  if ('sign' in i) { if (str(i.sign, 24)) o.sign = i.sign; else return null; }
  if ('id' in i) { if (str(i.id, 24)) o.id = i.id; else return null; }
  if ('msg' in i) { if (typeof i.msg === 'string') o.msg = cleanText(i.msg); else return null; }
  return o;
}

export function validate(raw) { // what the host accepts from a client -> { ok:true, msg } | { ok:false, reason }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !CLIENT_TYPES.includes(raw.t)) return { ok: false, reason: 'bad_message' };
  try { if (JSON.stringify(raw).length > NET.MAX_MSG_BYTES) return { ok: false, reason: 'too_big' }; } catch (e) { return { ok: false, reason: 'bad_message' }; }
  if (raw.t === 'hello') {
    if (!Number.isInteger(raw.v) || typeof raw.token !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(raw.token)) return { ok: false, reason: 'bad_hello' };
    return { ok: true, msg: { t: 'hello', v: raw.v, name: cleanName(raw.name), token: raw.token } };
  }
  if (raw.t === 'ping') return Number.isFinite(raw.ts) ? { ok: true, msg: { t: 'ping', ts: raw.ts } } : { ok: false, reason: 'bad_ping' };
  if (raw.t === 'ready') return typeof raw.r === 'boolean' ? { ok: true, msg: { t: 'ready', r: raw.r } } : { ok: false, reason: 'bad_message' };
  const i = cleanIntent(raw.i);
  return i ? { ok: true, msg: { t: 'intent', i } } : { ok: false, reason: 'bad_intent' };
}

export function createRateLimiter(perSec, now = () => Date.now()) { // token bucket: perSec intents per second, bursts up to perSec
  let tokens = perSec;
  let last = now();
  return { allow() { const t = now(); tokens = Math.min(perSec, tokens + ((t - last) / 1000) * perSec); last = t; if (tokens < 1) return false; tokens -= 1; return true; } };
}
export const coded = (code, message) => Object.assign(new Error(message || code), { code });
