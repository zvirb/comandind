import { FACTION_IDS } from "../data/gameData.js";
import { TransformComponent } from "../ecs/Component.js";

/** True when the page was opened with `?debug=sprites`. */
export function isSpriteTest(search = typeof window !== "undefined" ? window.location.search : "") {
    return new URLSearchParams(search).get("debug") === "sprites";
}

/**
 * Sprite pipeline check, opened with `?debug=sprites`: the two sample units in
 * eight headings, then
 * entities without art to show their labelled placeholders.
 */
export function spawnSpriteTest(factory) {
    const left = 140;
    const top = 160;
    const step = 64;
    [["main-tank", FACTION_IDS[0]], ["scout", FACTION_IDS[1]]].forEach(([unit, faction], row) => {
        for (let i = 0; i < 8; i++) {
            const entity = factory.createPlayerUnit(unit, left + i * step, top + row * step, faction);
            const transform = entity.getComponent(TransformComponent);
            transform.rotation = transform.prevRotation = (i / 8) * Math.PI * 2 - Math.PI / 2;
        }
    });
    ["main-tank", "rifle", "artillery", "air"].forEach((unit, i) => {
        factory.createPlayerUnit(unit, left + i * step, top + 2 * step, FACTION_IDS[1]);
    });
    factory.createBuilding("barracks", left + 5 * step, top + 2 * step, FACTION_IDS[0]);
}
