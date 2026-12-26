/**
 * Faction C Artillery: Braced quad-leg mortar walker with high-elevation brass arc-lobber.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createArcBarrel } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 365);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.82, 0);
  root.add(body);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.56, 2.75), vm.ivory);
  deck.position.set(0, 0.22, 0.1);
  body.add(deck);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.18, 2.05), vm.ivoryHi);
  hood.position.set(0, 0.54, 0.12);
  markTeam(hood);
  body.add(hood);

  // Rear stabilizer battery pack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.65, 0.85), vm.copper);
  pack.position.set(0, 0.62, 1.15);
  body.add(pack);

  // High-elevation brass arc mortar
  const turret = new THREE.Group();
  turret.position.set(0, 0.68, -0.05);
  body.add(turret);

  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.42, 8), vm.iron);
  turret.add(cradle);

  const mortar = createArcBarrel(THREE, vm, { length: 2.65, radius: 0.20, rings: 3 });
  mortar.group.rotation.x = 0.55;
  mortar.group.position.set(0, 0.30, -0.15);
  turret.add(mortar.group);

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -0.96, y: 0.80, z: -1.10, hipOut: 0.62, lowerLen: 0.92, thickness: 0.24, footR: 0.30 },
    { x: 0.96, y: 0.80, z: -1.10, hipOut: 0.62, lowerLen: 0.92, thickness: 0.24, footR: 0.30 },
    { x: -0.96, y: 0.80, z: 1.10, hipOut: 0.62, lowerLen: 0.92, thickness: 0.24, footR: 0.30 },
    { x: 0.96, y: 0.80, z: 1.10, hipOut: 0.62, lowerLen: 0.92, thickness: 0.24, footR: 0.30 }
  ]);

  return {
    root,
    turret,
    muzzles: [new THREE.Vector3(0, 3.15, -2.45)],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      mortar.tip.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.25 : 1.0);
    }
  };
}
