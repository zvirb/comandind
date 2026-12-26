/**
 * Faction C Light Tank (NW04 / Q54): Nimble tracked arc-skirmisher with domed
 * turret and single arc barrel mounted on the shared Voltaic raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase, createArcBarrel } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 355);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.58, 0);
  root.add(body);

  const chassis = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.24, 0.48, 8), vm.iron);
  chassis.position.set(0, 0.14, 0);
  body.add(chassis);

  const turret = new THREE.Group();
  turret.position.set(0, 0.40, 0);
  body.add(turret);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), vm.ivory);
  turret.add(dome);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.98, 0.20, 10), vm.ivoryHi);
  band.position.set(0, 0.24, 0);
  markTeam(band);
  turret.add(band);

  const arc = createArcBarrel(THREE, vm, { length: 1.85, radius: 0.12, rings: 2 });
  arc.group.position.set(0, 0.36, -0.78);
  turret.add(arc.group);

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 1.00,
    halfLength: 1.40,
    height: 0.66,
    podWidth: 0.36,
    wheelCount: 4
  });

  return {
    root,
    turret,
    tracks,
    muzzles: [new THREE.Vector3(0, 1.34, -2.72)],
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
      arc.tip.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.28 : 1.0);
    }
  };
}
