/** @jest-environment node */
import { runHeadlessMatch } from "../HeadlessMatchRunner.js";
import { expansionFields } from "../../../mapgen/SkirmishTerrain.js";
import { BuildingComponent, TransformComponent } from "../../../ecs/index.js";
import { sideOf } from "../../../ecs/combat/targeting.js";
test("second field", () => {
  const size = Number(process.env.SIZE || 256);
  const fields = expansionFields(size, size, 2);
  for (const seed of (process.env.SEEDS || "1").split(",").map(Number)) {
    const t0 = Date.now();
    let heldAt = {};
    const r = runHeadlessMatch({ seed, mapTiles: size, maxGameMinutes: Number(process.env.MIN || 15), stopWhen: ({ world }) => {
      for (const e of world.getEntitiesWith(BuildingComponent)) {
        const b = e.getComponent(BuildingComponent); const t = e.getComponent(TransformComponent);
        if (!(b.buildingType === "refinery" || b.isDropoff || b.isHeadquarters) || b.constructing) continue;
        const tx = t.x / 48, ty = t.y / 48;
        if (fields.some((f) => Math.hypot(f.x - tx, f.y - ty) < f.radius + 12)) { const s = sideOf(e); if (heldAt[s] == null) heldAt[s] = Math.round(world.simTimeMs / 60000 * 10) / 10; }
      }
      if (world.simTimeMs >= (Number(process.env.MIN||15)*60000 - 100) && !globalThis.__dumped) { globalThis.__dumped = 1; const ts = world.tileSize || 48;
        for (const e of world.getEntitiesWith(BuildingComponent)) { const b = e.getComponent(BuildingComponent); const t = e.getComponent(TransformComponent); const d = Math.min(...fields.map(f=>Math.hypot(f.x-t.x/48,f.y-t.y/48))); process.stdout.write(`B ${sideOf(e)} ${b.buildingType} hq=${!!b.isHeadquarters} drop=${!!b.isDropoff} @${Math.round(t.x/48)},${Math.round(t.y/48)} field=${Math.round(d)}\n`); } }
      return false;
    } });
    process.stdout.write(`SEC seed ${seed} ${Date.now()-t0}ms held=${JSON.stringify(heldAt)} outcome=${r.outcome} dur=${r.durationSeconds}\n`);
  }
}, 3600000);
