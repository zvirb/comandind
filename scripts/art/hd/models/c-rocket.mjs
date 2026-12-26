/**
 * Faction C Rocket: Voltaic heavy arc-lance anti-armour trooper.
 */
import { createInfantryRig, resetRigPose, applyWalkPose, applyFirePose, applyPronePose, applyDiePose } from "/hd/infantry-rig.mjs";
import { makeVoltaicMaterials, createArcBarrel } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 335);
  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorMid,
    vestColor: pal.copper,
    helmetColor: pal.porcelain,
    bootsColor: pal.darkSteel,
    skinColor: "#D6B296",
    accentColor: pal.accent,
    bulkScale: 1.06,
    seed: 335
  });

  // Heavy back capacitor box
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.42), vm.iron);
  cap.position.set(0, 0.05, 0.16);
  rig.backpackMount.add(cap);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.14), vm.ozone);
  glow.position.set(0, 0.15, 0.36);
  rig.backpackMount.add(glow);

  // Twin porcelain-ringed shoulder arc lance
  const lance = createArcBarrel(THREE, vm, { length: 1.25, radius: 0.11, rings: 3 });
  lance.group.position.set(0.08, 0.12, 0.22);
  rig.weaponMount.add(lance.group);

  // Keep death/prone frames clear of the 2px density-2 bottom contour margin
  rig.root.position.y = 0.22;

  return {
    root: rig.root,
    muzzles: [new THREE.Vector3(0.58, 1.85, -1.25)],
    applyPose(anim, frameIdx, totalFrames) {
      if (anim === "idle") {
        resetRigPose(rig);
        rig.hips.position.y = 1.38 + (frameIdx % 2 === 1 ? 0.04 : 0);
      } else if (anim === "move") {
        applyWalkPose(rig, frameIdx, totalFrames);
      } else if (anim === "fire") {
        applyFirePose(rig, frameIdx, "launcher");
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
