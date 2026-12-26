/**
 * Faction C Main Battle Tank: Broad-stance quad-leg Tesla tank with twin copper
 * coil drums and porcelain-ringed projector barrel.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createArcBarrel } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 360);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.88, 0);
  root.add(body);

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.56, 0.56, 8), vm.iron);
  lower.position.set(0, 0.14, 0);
  body.add(lower);

  // Side copper coil drums
  for (const side of [-1, 1]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.65, 10), vm.copper);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(side * 1.38, 0.52, 0.10);
    body.add(drum);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), vm.ozone);
    cap.position.set(side * 1.38, 0.52, -0.78);
    body.add(cap);
  }

  // Heavy domed Tesla turret
  const turret = new THREE.Group();
  turret.position.set(0, 0.48, 0);
  body.add(turret);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), vm.ivory);
  dome.scale.set(1.0, 0.78, 1.18);
  turret.add(dome);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.18, 10), vm.ivoryHi);
  topCap.position.set(0, 0.90, 0.05);
  markTeam(topCap);
  turret.add(topCap);

  const barrel = createArcBarrel(THREE, vm, { length: 2.35, radius: 0.15, rings: 3 });
  barrel.group.position.set(0, 0.42, -0.96);
  turret.add(barrel.group);

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -1.08, y: 0.86, z: -1.08, hipOut: 0.62, lowerLen: 0.98, thickness: 0.25, footR: 0.30 },
    { x: 1.08, y: 0.86, z: -1.08, hipOut: 0.62, lowerLen: 0.98, thickness: 0.25, footR: 0.30 },
    { x: -1.08, y: 0.86, z: 1.08, hipOut: 0.62, lowerLen: 0.98, thickness: 0.25, footR: 0.30 },
    { x: 1.08, y: 0.86, z: 1.08, hipOut: 0.62, lowerLen: 0.98, thickness: 0.25, footR: 0.30 }
  ]);

  return {
    root,
    turret,
    muzzles: [new THREE.Vector3(0, 1.78, -3.45)],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      barrel.tip.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.32 : 1.0);
    }
  };
}
