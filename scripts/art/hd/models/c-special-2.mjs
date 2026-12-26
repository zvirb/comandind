/**
 * Faction C Special 2 (NW13 / Q54): Mobile Capacitor / Field Relay with spinning
 * twin copper toroids and glowing cyan shield dome mounted on the shared Voltaic
 * raised-pod track base.
 */
import { makeVoltaicMaterials, addTrackBase, animateTrackBase } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 380);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.62, 0);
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

  const tracks = addTrackBase(THREE, root, vm, {
    halfWidth: 1.08,
    halfLength: 1.48,
    height: 0.66,
    podWidth: 0.38,
    wheelCount: 4
  });

  return {
    root,
    tracks,
    rotors: [ringA, ringB],
    muzzles: [new THREE.Vector3(0, 1.50, -1.1)],
    applyPose(anim, frameIdx) {
      animateTrackBase(tracks, anim, frameIdx);
      ringA.rotation.x = frameIdx * 0.65;
      ringB.rotation.z = frameIdx * -0.75;
      coreDome.scale.setScalar(anim === "idle" && frameIdx % 2 === 1 ? 1.15 : 1.0);
    }
  };
}
