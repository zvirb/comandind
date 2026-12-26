/**
 * Faction C Artillery (NW08 / Q54): Braced tracked mortar platform with
 * high-elevation brass arc-lobber on the shared Voltaic raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase, createArcBarrel } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 365);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.66, 0);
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

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 1.24,
    halfLength: 1.68,
    height: 0.72,
    podWidth: 0.44,
    wheelCount: 4
  });

  return {
    root,
    turret,
    tracks,
    muzzles: [new THREE.Vector3(0, 2.99, -2.45)],
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
      mortar.tip.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.25 : 1.0);
    }
  };
}
