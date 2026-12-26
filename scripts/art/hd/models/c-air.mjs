/**
 * Faction C Air: Twin-ducted brass & ivory counter-rotating gyro-cruiser.
 */
import { makeVoltaicMaterials } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 385);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 1.38, 0);
  root.add(body);

  // Brass-trimmed tear-drop ivory fuselage
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), vm.ivory);
  hull.scale.set(0.96, 0.72, 2.15);
  body.add(hull);

  const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 2.15), vm.ivoryHi);
  dorsal.position.set(0, 0.68, 0.25);
  markTeam(dorsal);
  body.add(dorsal);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.54, 10, 8), vm.glass);
  canopy.position.set(0, 0.34, -1.25);
  canopy.scale.set(0.95, 0.75, 1.25);
  body.add(canopy);

  // Cross-spar & twin brass counter-rotating rotor ducts
  const spar = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.26, 0.68), vm.copper);
  spar.position.set(0, 0.14, 0.05);
  body.add(spar);

  const rotors = [];
  for (const side of [-1, 1]) {
    const duct = new THREE.Group();
    duct.position.set(side * 2.18, 0.18, 0.05);
    body.add(duct);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.14, 8, 18), vm.copper);
    rim.rotation.x = Math.PI / 2;
    duct.add(rim);

    const band = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.07, 6, 18), vm.ivoryHi);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.10, 0);
    markTeam(band);
    duct.add(band);

    const blades = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.22), vm.steel);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 1.72), vm.steel);
    blades.add(b1, b2);
    duct.add(blades);
    rotors.push(blades);

    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.45, 0.12, 12), vm.ozone);
    glow.position.set(0, -0.22, 0);
    duct.add(glow);
  }

  // Tail vane
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.95), vm.copper);
  tail.position.set(0, 0.46, 2.02);
  tail.rotation.x = 0.24;
  body.add(tail);

  return {
    root,
    rotors,
    muzzles: [new THREE.Vector3(0, 1.12, -2.05)]
  };
}
