/**
 * Faction C Engineer: Voltaic coil-smith with brass gauge pack & spark wrench.
 */
import { createInfantryRig, resetRigPose, applyWalkPose, applyFirePose, applyPronePose, applyDiePose } from "/hd/infantry-rig.mjs";
import { makeVoltaicMaterials } from "/hd/voltaic-parts.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.voltaic;
  const vm = makeVoltaicMaterials(THREE, materials, pal, 340);
  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorHighlight,
    vestColor: pal.copper,
    helmetColor: pal.copperHighlight,
    bootsColor: pal.darkSteel,
    skinColor: "#D6B296",
    accentColor: pal.accent,
    bulkScale: 0.96,
    seed: 340
  });

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.42), vm.ivoryMid);
  pack.position.set(0, 0.06, 0.16);
  rig.backpackMount.add(pack);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), vm.ozone);
  orb.position.set(0, 0.50, 0.16);
  rig.backpackMount.add(orb);

  // Brass spark wrench
  const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.62), vm.steel);
  wrench.position.set(0, 0, -0.28);
  rig.weaponMount.add(wrench);
  const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), vm.ozone);
  spark.position.set(0, 0, -0.62);
  rig.weaponMount.add(spark);

  // Keep death/prone frames clear of the 2px density-2 bottom contour margin
  rig.root.position.y = 0.22;

  return {
    root: rig.root,
    muzzles: [new THREE.Vector3(0.55, 1.5, -0.9)],
    applyPose(anim, frameIdx, totalFrames) {
      if (anim === "idle") {
        resetRigPose(rig);
        rig.hips.position.y = 1.38 + (frameIdx % 2 === 1 ? 0.04 : 0);
      } else if (anim === "move") {
        applyWalkPose(rig, frameIdx, totalFrames);
      } else if (anim === "fire") {
        applyFirePose(rig, frameIdx, "work");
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
