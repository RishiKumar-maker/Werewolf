// A thin glowing line from a fingertip to wherever it points (debug now, the 2s point ray in Phase 8).
import * as THREE from 'three';

export function createPointRay(scene, length = 6) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), // axis along +Z, starts at the origin
    new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.55, toneMapped: false }),
  );
  mesh.rotation.order = 'YXZ';
  mesh.visible = false;
  scene.add(mesh);
  return {
    mesh,
    show(ray, len = length) { // ray = { origin, dir } in world space
      mesh.position.set(ray.origin.x, ray.origin.y, ray.origin.z);
      mesh.rotation.y = Math.atan2(ray.dir.x, ray.dir.z);
      mesh.rotation.x = -Math.asin(Math.max(-1, Math.min(1, ray.dir.y)));
      mesh.scale.z = len;
      mesh.visible = true;
    },
    hide() { mesh.visible = false; },
  };
}
