/**
 * Faction B Engineer (Nod-style charcoal/crimson stealth technician).
 */
import { createInfantryRig, resetRigPose, applyWalkPose, applyFirePose, applyPronePose, applyDiePose } from "/hd/infantry-rig.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorPrimary,
    vestColor: pal.darkSteel,
    helmetColor: pal.crimsonPrimary,
    bootsColor: pal.armorShadow,
    skinColor: "#C8A086",
    accentColor: pal.accent,
    bulkScale: 0.96,
    seed: 221
  });

  // Tech pack on back
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.82, 0.44),
    materials.createArmorMaterial(pal.metal, { seed: 222, seamCount: 2, rivetDensity: 0.3 })
  );
  pack.position.set(0, 0.06, 0.18);
  rig.backpackMount.add(pack);

  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.18, 0.12),
    materials.createEmissiveMaterial("#FF3322", 1.35)
  );
  glow.position.set(0, 0.24, 0.40);
  rig.backpackMount.add(glow);

  // Welding tool in right hand
  const tool = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.18, 0.56),
    materials.createMetalMaterial(pal.metal, { seed: 223 })
  );
  tool.position.set(0, 0.0, -0.26);
  rig.weaponMount.add(tool);

  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.18, 6),
    materials.createEmissiveMaterial("#FFAA22", 1.6)
  );
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0, 0, -0.58);
  rig.weaponMount.add(tip);

  return {
    root: rig.root,
    muzzles: [new THREE.Vector3(0.55, 1.5, -0.85)],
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
        rig.hips.position.z += 0.70 * t;
      }
    }
  };
}
