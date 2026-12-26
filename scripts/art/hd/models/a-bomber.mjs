/**
 * Faction A Bomber: GDI Heavy Quad-Ducted VTOL Tactical Bomber.
 * Wide desert-gold twin-boom flying-fortress airframe with 4 tilting ducted
 * fans, glazed cockpit canopy, under-wing ordnance pods, and team wing stripes.
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 61, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 62, seamCount: 3, rivetDensity: 0.7 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 63, seamCount: 3, rivetDensity: 0.8 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 64, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 65 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 66, roughness: 0.5 });
  const canopyMat = materials.createGlassMaterial(pal.accent);
  const thrustMat = materials.createEmissiveMaterial("#60E5FF", 1.85);
  const navRed = materials.createEmissiveMaterial("#FF4433", 1.2);
  const navGreen = materials.createEmissiveMaterial("#44FF77", 1.2);

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 1.35, 0);
  root.add(body);

  // Heavy central fuselage
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.92, 4.95), armorPrimary);
  fuselage.position.set(0, 0.0, 0.15);
  body.add(fuselage);

  // Armored sloped dolphin nose
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.68, 1.45), armorHighlight);
  nose.position.set(0, -0.06, -2.65);
  nose.rotation.x = 0.22;
  body.add(nose);

  // Wide glazed cockpit canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.42, 1.35), canopyMat);
  canopy.position.set(0, 0.52, -1.78);
  canopy.rotation.x = 0.24;
  body.add(canopy);

  // Dorsal spine & tail stabilizer bridge
  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 3.25), armorHighlight);
  spine.position.set(0, 0.58, 0.65);
  markTeam(spine);
  body.add(spine);

  // Swept wide main wing
  const wing = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.26, 2.05), armorPrimary);
  wing.position.set(0, 0.22, -0.15);
  body.add(wing);

  // Wing leading-edge reinforcement & team bands
  const wingBandL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.30, 1.96), armorHighlight);
  wingBandL.position.set(-2.35, 0.24, -0.15);
  markTeam(wingBandL);
  body.add(wingBandL);

  const wingBandR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.30, 1.96), armorHighlight);
  wingBandR.position.set(2.35, 0.24, -0.15);
  markTeam(wingBandR);
  body.add(wingBandR);

  // Twin tail booms + high horizontal stabilizer
  for (const side of [-1, 1]) {
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.56, 3.4), armorMid);
    boom.position.set(side * 1.45, 0.16, 1.78);
    body.add(boom);

    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 1.15), armorHighlight);
    vTail.position.set(side * 1.45, 0.85, 2.95);
    vTail.rotation.x = 0.26;
    body.add(vTail);

    // Wingtip nav lights
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), side < 0 ? navRed : navGreen);
    nav.position.set(side * 3.96, 0.24, -0.45);
    body.add(nav);
  }

  const hTail = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.18, 0.92), armorDark);
  hTail.position.set(0, 1.32, 3.12);
  body.add(hTail);

  // 4 Tilting ducted-fan VTOL nacelles
  const rotors = [];
  for (const nx of [-3.35, -2.05, 2.05, 3.35]) {
    const nacelle = new THREE.Group();
    nacelle.position.set(nx, 0.05, -0.05);
    body.add(nacelle);

    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.62, 14, 1, true), darkSteel);
    nacelle.add(shroud);

    const ringTop = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 8, 16), metal);
    ringTop.rotation.x = Math.PI / 2;
    ringTop.position.set(0, 0.28, 0);
    nacelle.add(ringTop);

    const hub = new THREE.Group();
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.14), metal);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.95), metal);
    hub.add(blade1, blade2);
    nacelle.add(hub);
    rotors.push(hub);

    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.30, 0.12, 12), thrustMat);
    glow.position.set(0, -0.32, 0);
    nacelle.add(glow);
  }

  // Under-belly bomb bays
  for (const bx of [-0.52, 0.52]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 2.35, 10), armorDark);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(bx, -0.58, -0.15);
    body.add(pod);
  }

  return {
    root,
    rotors,
    muzzles: [
      new THREE.Vector3(-0.52, 0.72, -1.6),
      new THREE.Vector3(0.52, 0.72, -1.6)
    ]
  };
}
