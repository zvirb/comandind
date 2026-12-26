/**
 * Faction C Special 2: Mobile Capacitor / Field Relay Walker with spinning
 * twin copper toroids and glowing cyan shield dome.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 380);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.88, 0);
  root.add(body);

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.42, 0.56, 8), vm.ivory);
  body.add(hull);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.18, 8), vm.ivoryHi);
  cap.position.set(0, 0.34, 0);
  markTeam(cap);
  body.add(cap);

  const coreDome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 8), vm.ozone);
  coreDome.position.set(0, 0.88, 0);
  body.add(coreDome);

  // Spinning gyroscopic copper field rings
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.11, 8, 18), vm.copper);
  ringA.position.set(0, 0.88, 0);
  body.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.09, 8, 18), vm.porcelain);
  ringB.position.set(0, 0.88, 0);
  ringB.rotation.y = Math.PI / 2;
  body.add(ringB);

  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -0.96, y: 0.86, z: -0.96, hipOut: 0.56, lowerLen: 0.96, thickness: 0.22, footR: 0.26 },
    { x: 0.96, y: 0.86, z: -0.96, hipOut: 0.56, lowerLen: 0.96, thickness: 0.22, footR: 0.26 },
    { x: -0.96, y: 0.86, z: 0.96, hipOut: 0.56, lowerLen: 0.96, thickness: 0.22, footR: 0.26 },
    { x: 0.96, y: 0.86, z: 0.96, hipOut: 0.56, lowerLen: 0.96, thickness: 0.22, footR: 0.26 }
  ]);

  return {
    root,
    rotors: [ringA, ringB],
    muzzles: [new THREE.Vector3(0, 1.76, -1.1)],
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
      ringA.rotation.x = frameIdx * 0.65;
      ringB.rotation.z = frameIdx * -0.75;
      coreDome.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.15 : 1.0);
    }
  };
}
