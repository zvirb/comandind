/**
 * Faction C Harvester (NW10 / Q54): Tracked crystal-siphon harvester with
 * glowing green mineral vat mounted on the shared Voltaic raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 320);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.66, 0);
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

  // SZ04 high-res detail: cab trim rail, corner beacons, & rear vents
  const cabRail = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.10, 1.34), vm.copper);
  cabRail.position.set(0, 0.44, -1.05);
  body.add(cabRail);
  for (const side of [-0.66, 0.66]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), vm.ozone);
    lamp.position.set(side, 0.92, -1.62);
    body.add(lamp);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.28), vm.steel);
    guard.position.set(side * 1.05, 0.24, -1.58);
    body.add(guard);
  }
  const cabBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.16, 8), vm.copper);
  cabBeacon.position.set(0.55, 1.14, -0.78);
  body.add(cabBeacon);
  const cabBeaconTip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), vm.ozone);
  cabBeaconTip.position.set(0.55, 1.24, -0.78);
  body.add(cabBeaconTip);

  // Rear brass-rimmed glass crystal vat with containment ribs & sight gauges
  const vatOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.86, 0.78, 12), vm.copper);
  vatOuter.position.set(0, 0.72, 0.82);
  body.add(vatOuter);

  const vatBand = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.09, 7, 16), vm.ivoryHi);
  vatBand.rotation.x = Math.PI / 2;
  vatBand.position.set(0, 1.08, 0.82);
  markTeam(vatBand);
  body.add(vatBand);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.82, 0.12), vm.iron);
    rib.position.set(Math.cos(a) * 0.90, 0.72, 0.82 + Math.sin(a) * 0.90);
    rib.rotation.y = -a;
    body.add(rib);
  }
  for (const side of [-1, 1]) {
    const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.18), vm.crystal);
    gauge.position.set(side * 0.90, 0.72, 0.82);
    body.add(gauge);
  }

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
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.10, 8, 14), vm.copper);
  ring.rotation.x = Math.PI / 2;
  collector.add(ring);
  for (const side of [-0.36, 0.36]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.56, 8), vm.copper);
    strut.rotation.x = Math.PI / 2;
    strut.position.set(side, 0.06, 0.22);
    collector.add(strut);
  }
  const beam = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), vm.ozone);
  beam.position.set(0, -0.08, -0.22);
  collector.add(beam);
  body.add(collector);

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 1.18,
    halfLength: 1.78,
    height: 0.72,
    podWidth: 0.42,
    wheelCount: 5
  });

  return {
    root,
    tracks,
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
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
