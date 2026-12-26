/**
 * Faction C Light Tank: Nimble quad-leg arc-skirmisher walker.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createArcBarrel } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 355);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.78, 0);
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

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -0.82, y: 0.78, z: -0.82, hipOut: 0.50, lowerLen: 0.88, thickness: 0.21, footR: 0.25 },
    { x: 0.82, y: 0.78, z: -0.82, hipOut: 0.50, lowerLen: 0.88, thickness: 0.21, footR: 0.25 },
    { x: -0.82, y: 0.78, z: 0.82, hipOut: 0.50, lowerLen: 0.88, thickness: 0.21, footR: 0.25 },
    { x: 0.82, y: 0.78, z: 0.82, hipOut: 0.50, lowerLen: 0.88, thickness: 0.21, footR: 0.25 }
  ]);

  return {
    root,
    turret,
    muzzles: [new THREE.Vector3(0, 1.54, -2.72)],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      arc.tip.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.28 : 1.0);
    }
  };
}
