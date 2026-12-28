/**
 * Faction C Bomber: Armored rigid Voltaic zeppelin/dirigible bomber with
 * riveted ivory gasbag, iron truss ribs, brass gondola, and twin prop pods.
 */
import { makeVoltaicMaterials } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 395);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 1.65, 0);
  root.add(body);

  // Giant riveted ivory dirigible hull
  const bag = new THREE.Mesh(new THREE.SphereGeometry(1.58, 48, 32), vm.ivory);
  bag.scale.set(0.95, 0.86, 2.25);
  body.add(bag);

  // Iron & brass reinforcement ribs + team bands
  const hullAt = (z) => Math.sqrt(Math.max(0, 1 - (z / (1.58 * 2.25)) ** 2)); // share of its full width
  for (const rz of [-2.9, -2.3, -1.85, -1.2, -0.6, 0.0, 0.6, 1.2, 1.85, 2.4]) {
    const wide = rz === 0;
    const copper = Math.abs(rz) === 1.85;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.56 * hullAt(rz), wide ? 0.11 : copper ? 0.07 : 0.03, 8, 56), wide ? vm.ivoryHi : copper ? vm.copper : vm.iron);
    rib.scale.set(0.95, 0.86, 1);
    rib.position.set(0, 0, rz);
    if (wide) markTeam(rib);
    body.add(rib);
  }

  // Team colour along the back, following the curve of the hull
  const dorsal = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 12, 0, Math.PI * 2, 0, 0.62), vm.ivoryHi);
  dorsal.scale.copy(bag.scale);
  markTeam(dorsal);
  body.add(dorsal);

  // Nose brass cap & ozone beacon
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.5, 24), vm.copper);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0, -3.65);
  body.add(nose);

  // Cruciform tail fins with a swept front edge and a rudder behind
  const finShape = new THREE.Shape([[-1.0, -0.6], [-0.35, 0.62], [0.55, 0.75], [0.7, -0.6]].map(([z, r]) => new THREE.Vector2(z, r)));
  const rudderShape = new THREE.Shape([[0.76, -0.35], [0.62, 0.72], [0.92, 0.6], [1.0, -0.35]].map(([z, r]) => new THREE.Vector2(z, r)));
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const fin = new THREE.Group();
    for (const [shape, material] of [[finShape, vm.copper], [rudderShape, vm.ivoryMid]]) {
      const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }), material);
      plate.rotation.y = -Math.PI / 2; // the shape's x runs along the hull
      plate.position.x = 0.06;
      fin.add(plate);
    }
    fin.position.set(Math.sin(angle) * 1.15, Math.cos(angle) * 1.15, 2.55);
    fin.rotation.z = -angle;
    body.add(fin);
  }

  // Under-slung brass gondola & ozone bomb bay
  const gondola = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.56, 2.55), vm.iron);
  gondola.position.set(0, -1.25, -0.15);
  body.add(gondola);
  const bayGlow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 1.45), vm.ozone);
  bayGlow.position.set(0, -1.56, -0.15);
  body.add(bayGlow);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.26), vm.glass);
      pane.position.set(side * 0.54, -1.22, -1.15 + i * 0.4);
      body.add(pane);
    }
  }

  // Side propeller engine pods
  const rotors = [];
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 1.35, 10), vm.copper);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 1.82, -0.45, 0.15);
    body.add(pod);

    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.34), vm.iron);
    strut.position.set(side * 1.42, -0.45, 0.15);
    body.add(strut);

    const prop = new THREE.Group();
    prop.position.set(side * 1.82, -0.45, 0.92);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.10, 0.06), vm.steel);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.88, 0.06), vm.steel);
    prop.add(p1, p2);
    body.add(prop);
    rotors.push(prop);
  }

  return {
    root,
    rotors,
    muzzles: [new THREE.Vector3(0, 0.15, -1.2)],
    applyPose(anim, frameIdx) {
      for (const r of rotors) r.rotation.z = frameIdx * 0.9;
    }
  };
}
