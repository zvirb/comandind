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
  const bag = new THREE.Mesh(new THREE.SphereGeometry(1.58, 16, 12), vm.ivory);
  bag.scale.set(0.95, 0.86, 2.25);
  body.add(bag);

  // Iron & brass reinforcement ribs + team bands
  for (const rz of [-1.85, 0.0, 1.85]) {
    const sc = rz === 0 ? 1.0 : 0.82;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.48 * sc, 0.11, 8, 20), rz === 0 ? vm.ivoryHi : vm.copper);
    rib.position.set(0, 0, rz);
    if (rz === 0) markTeam(rib);
    body.add(rib);
  }

  // Top team dorsal stripe
  const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 3.65), vm.ivoryHi);
  dorsal.position.set(0, 1.32, 0.1);
  markTeam(dorsal);
  body.add(dorsal);

  // Nose brass cap & ozone beacon
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.72, 10), vm.copper);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0, -3.65);
  body.add(nose);

  // Cruciform tail fins
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 1.55), vm.copper);
    fin.position.set(Math.sin(angle) * 1.15, Math.cos(angle) * 1.15, 2.65);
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
