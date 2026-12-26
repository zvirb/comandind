/**
 * Faction C Scout: Agile tripedal strider with brass sensor dome & light arc prod.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 345);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.92, 0);
  root.add(body);

  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 8), vm.ivory);
  hull.scale.set(1.0, 0.68, 1.28);
  hull.position.set(0, 0.35, 0);
  body.add(hull);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.20, 10), vm.ivoryHi);
  cap.position.set(0, 0.88, 0);
  markTeam(cap);
  body.add(cap);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), vm.ozone);
  eye.position.set(0, 0.42, -1.06);
  body.add(eye);

  const mast = createTeslaCoil(THREE, vm, { height: 0.95, radius: 0.14, rings: 2 });
  mast.group.position.set(0, 0.92, 0.32);
  body.add(mast.group);

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -0.78, y: 0.90, z: -0.72, hipOut: 0.48, lowerLen: 0.98, thickness: 0.18, footR: 0.22 },
    { x: 0.78, y: 0.90, z: -0.72, hipOut: 0.48, lowerLen: 0.98, thickness: 0.18, footR: 0.22 },
    { x: 0.0, y: 0.90, z: 0.96, hipOut: 0.45, lowerLen: 0.98, thickness: 0.18, footR: 0.22 }
  ]);

  return {
    root,
    muzzles: [new THREE.Vector3(0, 1.34, -1.2)],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      mast.orb.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.25 : 1.0);
    }
  };
}
