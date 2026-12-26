/**
 * Faction C AA: Tall tripod sky-coil walker with rotating twin copper discharge horns.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 370);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 1.05, 0);
  root.add(body);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.56, 8), vm.ivory);
  body.add(hub);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.90, 0.20, 8), vm.ivoryHi);
  cap.position.set(0, 0.36, 0);
  markTeam(cap);
  body.add(cap);

  // Rotating twin sky-coil horns
  const rotor = new THREE.Group();
  rotor.position.set(0, 0.48, 0);
  body.add(rotor);

  for (const sx of [-0.52, 0.52]) {
    const horn = createTeslaCoil(THREE, vm, { height: 1.45, radius: 0.17, rings: 3 });
    horn.group.position.set(sx, 0, 0);
    horn.group.rotation.z = sx < 0 ? 0.18 : -0.18;
    rotor.add(horn.group);
  }

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -0.92, y: 1.02, z: -0.78, hipOut: 0.55, lowerLen: 1.10, thickness: 0.20, footR: 0.24 },
    { x: 0.92, y: 1.02, z: -0.78, hipOut: 0.55, lowerLen: 1.10, thickness: 0.20, footR: 0.24 },
    { x: 0.0, y: 1.02, z: 1.02, hipOut: 0.50, lowerLen: 1.10, thickness: 0.20, footR: 0.24 }
  ]);

  return {
    root,
    rotors: [rotor],
    muzzles: [
      new THREE.Vector3(-0.75, 2.95, 0),
      new THREE.Vector3(0.75, 2.95, 0)
    ],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      rotor.rotation.y = frameIdx * 0.7;
    }
  };
}
