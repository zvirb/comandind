/**
 * Faction C Builder: Heavy 6-legged mobile Tesla-foundry walker.
 * Unfolds copper coil tower and braces legs during 4-frame deploy animation.
 */
import { makeVoltaicMaterials, addWalkerLegs, animateWalkerLegs, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 310);
  const { markTeam } = materials;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.95, 0);
  root.add(body);

  // Heavy domed enamel foundry chassis
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 2.05, 0.55, 8), vm.iron);
  basePlate.position.set(0, 0.12, 0);
  body.add(basePlate);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.72, 0.72, 8), vm.ivory);
  torso.position.set(0, 0.72, 0);
  body.add(torso);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), vm.ivoryHi);
  dome.position.set(0, 1.05, 0);
  markTeam(dome);
  body.add(dome);

  // Brass prow observation deck
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.42, 1.05), vm.copper);
  bridge.position.set(0, 0.72, -1.68);
  body.add(bridge);
  const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.14), vm.glass);
  viewport.position.set(0, 0.78, -2.20);
  body.add(viewport);

  // Deployable central Tesla foundry spire
  const spire = createTeslaCoil(THREE, vm, { height: 1.65, radius: 0.30, rings: 3 });
  spire.group.position.set(0, 1.55, 0.1);
  body.add(spire.group);

  // Side capacitor drums
  for (const side of [-1, 1]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.45, 10), vm.copper);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(side * 1.68, 0.75, 0.1);
    body.add(drum);
  }

  // 6 heavy walker legs
  const legs = addWalkerLegs(THREE, root, vm, [
    { x: -1.42, y: 0.92, z: -1.35, hipOut: 0.72, lowerLen: 1.05, thickness: 0.28, footR: 0.34 },
    { x: 1.42, y: 0.92, z: -1.35, hipOut: 0.72, lowerLen: 1.05, thickness: 0.28, footR: 0.34 },
    { x: -1.62, y: 0.92, z: 0.0, hipOut: 0.80, lowerLen: 1.05, thickness: 0.28, footR: 0.34 },
    { x: 1.62, y: 0.92, z: 0.0, hipOut: 0.80, lowerLen: 1.05, thickness: 0.28, footR: 0.34 },
    { x: -1.42, y: 0.92, z: 1.35, hipOut: 0.72, lowerLen: 1.05, thickness: 0.28, footR: 0.34 },
    { x: 1.42, y: 0.92, z: 1.35, hipOut: 0.72, lowerLen: 1.05, thickness: 0.28, footR: 0.34 }
  ]);

  return {
    root,
    applyPose(anim, frameIdx) {
      animateWalkerLegs(legs, anim, frameIdx);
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
