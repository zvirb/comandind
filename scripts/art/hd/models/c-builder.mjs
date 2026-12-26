/**
 * Faction C Builder (NW11 / Q54): Heavy tracked mobile Tesla-foundry vehicle.
 * Unfolds copper coil tower during 4-frame deploy animation on the shared
 * Voltaic raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 310);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.82, 0);
  root.add(body);

  // Heavy domed enamel foundry chassis
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 2.05, 0.55, 8), vm.iron);
  basePlate.position.set(0, 0.12, 0);
  body.add(basePlate);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.72, 0.72, 8), vm.ivory);
  torso.position.set(0, 0.72, 0);
  body.add(torso);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), vm.ivoryHi);
  dome.position.set(0, 1.05, 0);
  markTeam(dome);
  body.add(dome);

  // SZ04 high-res detail: copper meridian ribs & porcelain dome collar
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.40, 0.05, 6, 18, Math.PI), vm.copper);
    rib.position.set(0, 1.05, 0);
    rib.rotation.y = (i / 4) * Math.PI;
    body.add(rib);
  }
  const baseCollar = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.065, 6, 20), vm.porcelain);
  baseCollar.rotation.x = Math.PI / 2;
  baseCollar.position.set(0, 1.06, 0);
  body.add(baseCollar);

  // Brass prow observation deck + twin micro beacons & deck bolts
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.42, 1.05), vm.copper);
  bridge.position.set(0, 0.72, -1.68);
  body.add(bridge);
  const bridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.10, 1.12), vm.iron);
  bridgeTrim.position.set(0, 0.50, -1.68);
  body.add(bridgeTrim);
  const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.14), vm.glass);
  viewport.position.set(0, 0.78, -2.20);
  body.add(viewport);
  for (const side of [-0.52, 0.52]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), vm.ozone);
    lamp.position.set(side, 0.96, -2.02);
    body.add(lamp);
  }

  // Rear twin exhaust manifolds & armored stabilizer bumper lugs
  for (const side of [-1, 1]) {
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.62, 8), vm.iron);
    exh.rotation.x = Math.PI / 2.6;
    exh.position.set(side * 0.86, 0.82, 1.62);
    body.add(exh);
    const exhRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 10), vm.copper);
    exhRing.rotation.x = Math.PI / 2.6;
    exhRing.position.set(side * 0.86, 0.92, 1.78);
    body.add(exhRing);

    for (const lz of [-1.25, 1.25]) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.36), vm.steel);
      lug.position.set(side * 1.56, 0.18, lz);
      body.add(lug);
    }
  }

  // Deployable central Tesla foundry spire
  const spire = createTeslaCoil(THREE, vm, { height: 1.65, radius: 0.30, rings: 3 });
  spire.group.position.set(0, 1.55, 0.1);
  body.add(spire.group);

  // Side capacitor drums with porcelain insulator rings & power conduits
  for (const side of [-1, 1]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.45, 12), vm.copper);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(side * 1.68, 0.75, 0.1);
    body.add(drum);
    for (const cz of [-0.46, 0.1, 0.66]) {
      const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 6, 12), vm.porcelain);
      cRing.position.set(side * 1.68, 0.75, cz);
      body.add(cRing);
    }
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 8), vm.copper);
    conduit.rotation.z = side * 0.85;
    conduit.position.set(side * 1.15, 1.36, 0.1);
    body.add(conduit);
    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.14, 10), vm.iron);
    endCap.rotation.x = Math.PI / 2;
    endCap.position.set(side * 1.68, 0.75, -0.68);
    body.add(endCap);
  }

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 1.68,
    halfLength: 2.15,
    height: 0.90,
    podWidth: 0.58,
    wheelCount: 5
  });

  return {
    root,
    tracks,
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
      if (anim === "deploy") {
        const t = (frameIdx + 1) / 4;
        spire.group.position.y = 1.55 + t * 0.85;
        spire.group.scale.setScalar(1.0 + t * 0.2);
        spire.orb.scale.setScalar(1.0 + t * 0.35);
      } else {
        spire.group.position.y = 1.55;
        spire.group.scale.setScalar(1.0);
        spire.orb.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.18 : 1.0);
      }
    }
  };
}
