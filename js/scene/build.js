// Geometry helpers: positioned parts merged into one draw call.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function part(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { // rotate about the origin, then move
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  return geo.translate(x, y, z);
}
export const merge = (parts) => mergeGeometries(parts, false);
