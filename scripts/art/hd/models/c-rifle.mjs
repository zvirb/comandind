/**
 * Faction C Rifle: Voltaic shock trooper with brass dome helmet & arc carbine.
 */
import { createInfantryRig, resetRigPose, applyWalkPose, applyFirePose, applyPronePose, applyDiePose } from "/hd/infantry-rig.mjs";
import { makeVoltaicMaterials, createTeslaCoil } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 330);
  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorPrimary,
    vestColor: pal.darkSteel,
    helmetColor: pal.copper,
    bootsColor: pal.darkSteel,
    skinColor: "#D6B296",
    accentColor: pal.accent,
    bulkScale: 1.0,
    seed: 330
  });

  // Back copper coil pack
  const coil = createTeslaCoil(THREE, vm, { height: 0.72, radius: 0.16, rings: 2 });
  coil.group.position.set(0, -0.18, 0.20);
  rig.backpackMount.add(coil.group);

  // Arc carbine
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.82), vm.copper);
  gun.position.set(0, 0, -0.34);
  rig.weaponMount.add(gun);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), vm.ozone);
  tip.position.set(0, 0, -0.80);
  rig.weaponMount.add(tip);

  // Keep death/prone frames clear of the 2px density-2 bottom contour margin
  rig.root.position.y = 0.22;

  return {
    root: rig.root,
    muzzles: [new THREE.Vector3(0.55, 1.55, -1.15)],
    applyPose(anim, frameIdx, totalFrames) {
      if (anim === "idle") {
        resetRigPose(rig);
        coil.orb.scale.setScalar(frameIdx % 2 === 1 ? 1.25 : 0.95);
      } else if (anim === "move") {
        applyWalkPose(rig, frameIdx, totalFrames);
      } else if (anim === "fire") {
        applyFirePose(rig, frameIdx, "rifle");
      } else if (anim === "prone") {
        applyPronePose(rig, frameIdx);
      } else if (anim === "death") {
        applyDiePose(rig, frameIdx, totalFrames);
        const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
        rig.hips.position.z += 0.80 * t;
      }
    }
  };
}
