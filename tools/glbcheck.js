// Phase 13: checks a loaded avatar GLB against the contract in the spec (7.3). Pure: works on any object with scene.traverse() and animations.
export const CLIPS = Object.freeze(['idle', 'nod', 'shake', 'shrug', 'gasp', 'thumbsUp', 'thumbsDown', 'raiseHand', 'point', 'slam', 'shoot', 'headsDown', 'slump']);
export const BONES = Object.freeze(['Hips', 'Spine', 'Chest', 'Head', 'LeftUpperArm', 'LeftLowerArm', 'LeftHand', 'RightUpperArm', 'RightLowerArm', 'RightHand']);
export const MATERIALS = Object.freeze(['Skin', 'Outfit', 'Accent', 'Hair']);
export const LIMITS = Object.freeze({ triangles: 12000, bytes: 1.5 * 1024 * 1024 });

export function countTriangles(root) {
  let n = 0;
  root.traverse((o) => {
    const g = o.isMesh && o.geometry;
    if (g) n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return Math.round(n);
}

// returns [{ level: 'ok' | 'warn' | 'fail', text }]; missing clips only warn (the game falls back to idle with one logged warning)
export function checkAvatar(gltf, bytes) {
  const rows = [];
  const add = (level, text) => rows.push({ level, text });
  let body = null;
  const bones = new Set();
  gltf.scene.traverse((o) => { if (o.name === 'Body' && o.isMesh) body = o; if (o.isBone) bones.add(o.name); });
  add(body ? 'ok' : 'fail', "mesh 'Body' exists");
  add(body && body.isSkinnedMesh ? 'ok' : 'fail', "'Body' is a skinned mesh (one mesh, one skeleton)");
  const mats = new Set();
  if (body) (Array.isArray(body.material) ? body.material : [body.material]).forEach((m) => { if (m) mats.add(m.name); });
  MATERIALS.forEach((m) => add(mats.has(m) ? 'ok' : 'fail', `material named ${m}`));
  const noBones = BONES.filter((b) => !bones.has(b));
  add(noBones.length ? 'fail' : 'ok', noBones.length ? `bones missing: ${noBones.join(', ')}` : 'standard bones present');
  const have = new Set((gltf.animations || []).map((a) => a.name));
  const noClips = CLIPS.filter((c) => !have.has(c));
  add(noClips.length ? 'warn' : 'ok', noClips.length ? `clips missing, they fall back to idle: ${noClips.join(', ')}` : `all ${CLIPS.length} clips present`);
  const tris = countTriangles(gltf.scene);
  add(tris <= LIMITS.triangles ? 'ok' : 'fail', `${tris} triangles (max ${LIMITS.triangles})`);
  add(bytes <= LIMITS.bytes ? 'ok' : 'fail', `${(bytes / 1048576).toFixed(2)} MB (max 1.5)`);
  return rows;
}
