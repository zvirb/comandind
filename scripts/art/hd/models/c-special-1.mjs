/**
 * Faction C Special 1: Heavy Siege Coil Strider — towering triple-ringed spire
 * on 4 reinforced cast-iron legs with glowing ozone plasma core.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 375);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 1.02, 0);
  root.add(body);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.88, 0.62, 8), vm.iron);
  body.add(plinth);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.54, 0.42, 8), vm.ivory);
  collar.position.set(0, 0.50, 0);
  body.add(collar);

  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.20, 8), vm.ivoryHi);
  plate.position.set(0, 0.78, 0);
  markTeam(plate);
  body.add(plate);

  // Towering central high-voltage spire
  const spire = createTeslaCoil(THREE, vm, { height: 2.35, radius: 0.34, rings: 4 });
  spire.group.position.set(0, 0.85, 0);
  body.add(spire.group);

  // 4 glowing side plasma conduits
  for (const [sx, sz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.88, 8), vm.ozone);
    pylon.position.set(sx * 0.86, 0.68, sz * 0.86);
    body.add(pylon);
  }

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -1.32, y: 1.0, z: -1.32, hipOut: 0.72, lowerLen: 1.12, thickness: 0.28, footR: 0.34 },
    { x: 1.32, y: 1.0, z: -1.32, hipOut: 0.72, lowerLen: 1.12, thickness: 0.28, footR: 0.34 },
    { x: -1.32, y: 1.0, z: 1.32, hipOut: 0.72, lowerLen: 1.12, thickness: 0.28, footR: 0.34 },
    { x: 1.32, y: 1.0, z: 1.32, hipOut: 0.72, lowerLen: 1.12, thickness: 0.28, footR: 0.34 }
  ]);

  return {
    root,
    muzzles: [new THREE.Vector3(0, 4.35, -0.35)],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      spire.orb.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.35 : 1.0);
    }
  };
}
