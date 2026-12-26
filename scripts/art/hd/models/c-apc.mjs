/**
 * Faction C APC (NW07 / Q54): Domed armoured personnel carrier with porcelain
 * viewports mounted on the shared Voltaic raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 350);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.58, 0);
  root.add(body);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.82, 2.75), vm.ivory);
  hull.position.set(0, 0.42, 0.05);
  body.add(hull);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.86, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), vm.ivoryHi);
  dome.scale.set(1.0, 0.72, 1.35);
  dome.position.set(0, 0.80, 0.05);
  markTeam(dome);
  body.add(dome);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 0.14), vm.glass);
  visor.position.set(0, 0.56, -1.34);
  body.add(visor);

  for (const side of [-1, 1]) {
    for (const pz of [-0.55, 0.55]) {
      const port = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 10), vm.glass);
      port.rotation.z = Math.PI / 2;
      port.position.set(side * 0.90, 0.48, pz);
      body.add(port);
    }
  }

  // Light roof discharge turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.38, -0.25);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 0.24, 10), vm.copper);
  turret.add(cup);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.15, 8), vm.steel);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0, 0.06, -0.68);
  turret.add(bar);
  body.add(turret);

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 1.06,
    halfLength: 1.56,
    height: 0.64,
    podWidth: 0.36,
    wheelCount: 4
  });

  return {
    root,
    turret,
    tracks,
    muzzles: [new THREE.Vector3(0, 2.02, -1.65)],
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
    }
  };
}
