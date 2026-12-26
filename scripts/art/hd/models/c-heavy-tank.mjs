/**
 * Faction C Heavy Tank: Behemoth 6-legged Voltaic Dreadnought walker with
 * massive ivory dome, dual Tesla cannons, and twin side coil banks.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createArcBarrel, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 390);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 1.02, 0);
  root.add(body);

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.02, 0.62, 8), vm.iron);
  body.add(lower);

  const turret = new THREE.Group();
  turret.position.set(0, 0.42, 0);
  body.add(turret);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.56, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), vm.ivory);
  dome.scale.set(1.05, 0.80, 1.24);
  turret.add(dome);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.24, 0.22, 10), vm.ivoryHi);
  cap.position.set(0, 1.12, 0.08);
  markTeam(cap);
  turret.add(cap);

  // Twin heavy side Tesla coil banks
  for (const side of [-1, 1]) {
    const bank = createTeslaCoil(THREE, vm, { height: 1.25, radius: 0.20, rings: 2 });
    bank.group.position.set(side * 1.48, 0.28, 0.35);
    turret.add(bank.group);
  }

  // Dual heavy porcelain-ringed arc cannons
  for (const bx of [-0.48, 0.48]) {
    const bar = createArcBarrel(THREE, vm, { length: 2.65, radius: 0.16, rings: 3 });
    bar.group.position.set(bx, 0.48, -1.25);
    turret.add(bar.group);
  }

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -1.42, y: 0.98, z: -1.42, hipOut: 0.70, lowerLen: 1.08, thickness: 0.28, footR: 0.34 },
    { x: 1.42, y: 0.98, z: -1.42, hipOut: 0.70, lowerLen: 1.08, thickness: 0.28, footR: 0.34 },
    { x: -1.62, y: 0.98, z: 0.0, hipOut: 0.76, lowerLen: 1.08, thickness: 0.28, footR: 0.34 },
    { x: 1.62, y: 0.98, z: 0.0, hipOut: 0.76, lowerLen: 1.08, thickness: 0.28, footR: 0.34 },
    { x: -1.42, y: 0.98, z: 1.42, hipOut: 0.70, lowerLen: 1.08, thickness: 0.28, footR: 0.34 },
    { x: 1.42, y: 0.98, z: 1.42, hipOut: 0.70, lowerLen: 1.08, thickness: 0.28, footR: 0.34 }
  ]);

  return {
    root,
    turret,
    muzzles: [
      new THREE.Vector3(-0.48, 1.92, -3.95),
      new THREE.Vector3(0.48, 1.92, -3.95)
    ],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
    }
  };
}
