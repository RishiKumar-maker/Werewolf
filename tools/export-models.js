// Phase 13: tools/export-models.html. Builds the procedural models with the game's own code, saves them as .glb (GLTFExporter) and checks an avatar.glb against the contract.
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { S } from '../js/data/strings.js';
import { initRenderer, getCore } from '../js/core/renderer.js';
import { loadAssets } from '../js/scene/assets.js';
import { createStage } from '../js/scene/stage.js';
import { checkAvatar, countTriangles } from './glbcheck.js';

const T = S.tool;
const $ = (id) => document.getElementById(id);
const fill = (s, v) => Object.entries(v).reduce((t, [k, x]) => t.replace(`{${k}}`, x), s);
const say = (t) => { $('log').textContent += `${t}\n`; };
const grp = (x) => (x && (x.isObject3D ? x : x.group || x.root || x.object)) || null;
const hasMesh = (o) => { let m = false; o.traverse((c) => { if (c.isMesh) m = true; }); return m; };
const named = (scene, re) => { let hit = null; scene.traverse((o) => { if (!hit && re.test(o.name || '') && hasMesh(o)) hit = o; }); return hit; };
// where each model lives in the stage (names come from the Phase 4-7 builders; a part that is not found is reported, never guessed)
const PARTS = [
  ['avatar.glb', (st) => { const a = st.avatars; return grp(a && ((a.get && a.get(0)) || (a.list && a.list.find(Boolean)))); }],
  ['room.glb', (st) => grp(st.room)],
  ['chair.glb', (st, sc) => named(sc, /chair/i) || grp(st.seats && st.seats.chairs && st.seats.chairs[0])],
  ['candle.glb', (st, sc) => named(sc, /candle/i)],
  ['tablet.glb', (st, sc) => named(sc, /tablet/i)],
];
const made = []; // { file, blob }

function save(file, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function exportPart(file, src) {
  const o = src.clone(true);
  o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); // origin at the seat point, facing +Z
  const buf = await new GLTFExporter().parseAsync(o, { binary: true, maxTextureSize: 1024, onlyVisible: false });
  return { blob: new Blob([buf], { type: 'model/gltf-binary' }), tris: countTriangles(o) };
}
async function build() {
  $('build').disabled = true;
  $('status').textContent = T.building;
  $('parts').replaceChildren();
  made.length = 0;
  try {
    if (!initRenderer($('game'))) throw new Error('WebGL is not available');
    const core = getCore();
    const stage = createStage(core, await loadAssets());
    stage.setPlayers(4);
    for (const [file, get] of PARTS) {
      const row = document.createElement('div');
      row.className = 'row';
      const name = document.createElement('b');
      name.textContent = file;
      const info = document.createElement('span');
      row.append(name, info);
      $('parts').appendChild(row);
      let src = null;
      try { src = get(stage, core.scene); } catch (e) { say(`${file}: ${e.message}`); }
      if (!src) { info.textContent = T.missing; info.className = 'warn'; continue; }
      try {
        const { blob, tris } = await exportPart(file, src);
        made.push({ file, blob });
        info.textContent = fill(T.exported, { kb: Math.round(blob.size / 1024), tris });
        const b = document.createElement('button');
        b.textContent = T.download;
        b.addEventListener('click', () => save(file, blob));
        row.appendChild(b);
      } catch (e) { info.textContent = e.message; info.className = 'fail'; say(`${file}: ${e.stack || e.message}`); }
    }
    $('all').disabled = !made.length;
    $('status').textContent = T.ready;
  } catch (e) { $('status').textContent = fill(T.failed, { e: e.message }); say(e.stack || e.message); }
  $('build').disabled = false;
}
async function check(file) {
  const out = $('checkOut');
  out.replaceChildren();
  try {
    const buf = await file.arrayBuffer();
    const gltf = await new GLTFLoader().parseAsync(buf, '');
    for (const r of checkAvatar(gltf, buf.byteLength)) {
      const d = document.createElement('div');
      d.className = r.level;
      d.textContent = `${T[r.level]}  ${r.text}`;
      out.appendChild(d);
    }
  } catch (e) { out.textContent = fill(T.loadFail, { e: e.message }); }
}

$('title').textContent = T.title;
$('intro').textContent = T.intro;
$('build').textContent = T.build;
$('all').textContent = T.all;
$('checkTitle').textContent = T.check;
$('checkHint').textContent = T.checkHint;
$('useIt').textContent = T.useIt;
$('build').addEventListener('click', build);
$('all').addEventListener('click', () => made.forEach((m, i) => setTimeout(() => save(m.file, m.blob), i * 300)));
$('file').addEventListener('change', (e) => { if (e.target.files[0]) check(e.target.files[0]); });
