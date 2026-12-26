/**
 * Faction C AA (NW09 / Q54): Sky-coil anti-air chassis with rotating twin
 * copper discharge horns mounted on the shared Voltaic raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 370);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.68, 0);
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

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 0.96,
    halfLength: 1.32,
    height: 0.68,
    podWidth: 0.34,
    wheelCount: 4
  });

  return {
    root,
    rotors: [rotor],
    tracks,
    muzzles: [
      new THREE.Vector3(-0.75, 2.58, 0),
      new THREE.Vector3(0.75, 2.58, 0)
    ],
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
      rotor.rotation.y = frameIdx * 0.7;
    }
  };
}
