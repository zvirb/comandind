/**
 * Faction C Harvester: Quad-leg crystal-siphon walker with glowing green mineral vat.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 320);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.85, 0);
  root.add(body);

  // Enamel chassis hull
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 3.2), vm.iron);
  base.position.set(0, 0.12, 0);
  body.add(base);

  // Forward rounded ivory cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 1.25), vm.ivory);
  cab.position.set(0, 0.62, -1.05);
  body.add(cab);

  const cabCap = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 0.96), vm.ivoryHi);
  cabCap.position.set(0, 1.02, -1.05);
  markTeam(cabCap);
  body.add(cabCap);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 0.12), vm.glass);
  visor.position.set(0, 0.74, -1.68);
  body.add(visor);

  // Rear brass-rimmed glass crystal vat
  const vatOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.86, 0.78, 10), vm.copper);
  vatOuter.position.set(0, 0.72, 0.82);
  body.add(vatOuter);

  const vatBand = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.09, 7, 14), vm.ivoryHi);
  vatBand.rotation.x = Math.PI / 2;
  vatBand.position.set(0, 1.08, 0.82);
  markTeam(vatBand);
  body.add(vatBand);

  const cargo = new THREE.Group();
  cargo.position.set(0, 0.92, 0.82);
  for (const [cx, cz, r, h, rx, rz] of [
    [0, 0, 0.26, 0.85, 0.06, -0.05],
    [-0.36, -0.24, 0.20, 0.65, -0.18, 0.2],
    [0.36, -0.22, 0.18, 0.62, 0.16, -0.18],
    [-0.30, 0.34, 0.19, 0.60, 0.2, 0.16],
    [0.32, 0.32, 0.20, 0.66, -0.15, -0.2]
  ]) {
    const shard = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), vm.crystal);
    shard.position.set(cx, h * 0.35, cz);
    shard.rotation.set(rx, 0, rz);
    cargo.add(shard);
  }
  body.add(cargo);

  // Front siphon emitter claw
  const collector = new THREE.Group();
  collector.position.set(0, 0.25, -1.92);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.10, 8, 12), vm.copper);
  ring.rotation.x = Math.PI / 2;
  collector.add(ring);
  const beam = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), vm.ozone);
  beam.position.set(0, -0.08, -0.22);
  collector.add(beam);
  body.add(collector);

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -0.92, y: 0.82, z: -0.98, hipOut: 0.56, lowerLen: 0.92, thickness: 0.24, footR: 0.28 },
    { x: 0.92, y: 0.82, z: -0.98, hipOut: 0.56, lowerLen: 0.92, thickness: 0.24, footR: 0.28 },
    { x: -0.92, y: 0.82, z: 0.98, hipOut: 0.56, lowerLen: 0.92, thickness: 0.24, footR: 0.28 },
    { x: 0.92, y: 0.82, z: 0.98, hipOut: 0.56, lowerLen: 0.92, thickness: 0.24, footR: 0.28 }
  ]);

  return {
    root,
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      if (anim === "harvest") {
        collector.rotation.x = 0.25 + frameIdx * 0.12;
        beam.scale.setScalar(1.0 + frameIdx * 0.35);
        cargo.scale.setScalar(0.8 + frameIdx * 0.2);
      } else {
        collector.rotation.x = 0;
        beam.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.2 : 0.85);
        cargo.scale.setScalar(1.0);
      }
    }
  };
}
