/**
 * Faction C Special 1 (NW12 / Q54): Heavy Siege Coil Tank — towering
 * triple-ringed spire with glowing ozone plasma core mounted on the shared
 * Voltaic raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 375);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.82, 0);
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

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 1.48,
    halfLength: 1.88,
    height: 0.86,
    podWidth: 0.50,
    wheelCount: 5
  });

  return {
    root,
    tracks,
    muzzles: [new THREE.Vector3(0, 4.15, -0.35)],
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
      spire.orb.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.35 : 1.0);
    }
  };
}
