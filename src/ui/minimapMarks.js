/**
 * The marks on the radar map: a pip per unit in the shape of its side (DS22),
 * a square per building, a house for each headquarters, and the ring and label
 * that say an enemy was spotted. Sizes are CSS pixels on the map.
 */

import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { FACTION_IDS } from "../data/gameData.js";
import { teamColorEntryOfSide } from "../game/players.js";
import { FONT_FAMILIES, NEUTRAL_COLOR, getSignalColors, getTeamColors } from "../theme/index.js";
import { getUnitMinimapColor } from "./minimapMath.js";

const OUTLINE = "#0B0D10";
/** Drawn small, because a base has many of them. */
const SMALL_BUILDINGS = new Set(["wall", "pylon", "rail", "pipe", "sea-cable", "sea-pipe"]);
const RINGS_PER_SECOND = 1;
export const SPOTTED_TEXT = "Enemy spotted";
export const AIR_WARNING_TEXT = "Aircraft approaching";
export const RADIO_ORDER_TEXT = "Enemy radio order";

/** Banner label for active radar pings, prioritizing early air warning then radio intercepts (B08). */
export function pingLabelFor(pings) {
    if (!Array.isArray(pings) || pings.length === 0) return SPOTTED_TEXT;
    if (pings.some((ping) => ping?.kind === "air")) return AIR_WARNING_TEXT;
    if (pings.some((ping) => ping?.kind === "radio")) return RADIO_ORDER_TEXT;
    return SPOTTED_TEXT;
}

/** What stands for an entity on the map: "unit", "building", "small", "hq", or null for nothing. */
export function markKind(entity) {
    if (entity.hasComponent(UnitComponent)) return "unit";
    const building = entity.getComponent(BuildingComponent);
    if (!building) return null;
    if (building.isHeadquarters ?? (building.buildingType === "hq")) return "hq";
    return (building.isWall || SMALL_BUILDINGS.has(building.buildingType)) ? "small" : "building";
}

/**
 * Everything the map marks, lowest first: small parts, buildings, units, headquarters.
 * @param {(entity: Entity) => boolean} shows - whether the player may see it on the map
 * @param {((entity: Entity, at: {x: number, y: number}) => {x: number, y: number})|null} [locate] - optional displayed position override for units (e.g. magnetic anomaly jitter)
 */
export function marksFor(entities, shows = () => true, locate = null) {
    const layers = { small: [], building: [], unit: [], hq: [] };
    for (const entity of entities) {
        if (!entity.active || entity.destroyed) continue;
        const kind = markKind(entity);
        const at = entity.getComponent(TransformComponent);
        if (!kind || !at || !shows(entity)) continue;
        const pos = kind === "unit" && locate ? locate(entity, at) : at;
        const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
        const { faction } = owner;
        const side = owner.playerId ?? faction;
        const colorIndex = Number.isInteger(owner.colorIndex) ? owner.colorIndex : null;
        layers[kind].push({ kind, x: pos.x, y: pos.y, faction, side, colorIndex });
    }
    return [...layers.small, ...layers.building, ...layers.unit, ...layers.hq];
}

function pip(ctx, shape, x, y, r) {
    ctx.beginPath();
    if (shape === "diamond") {
        ctx.moveTo(x, y - r - 0.6);
        ctx.lineTo(x + r + 0.6, y);
        ctx.lineTo(x, y + r + 0.6);
        ctx.lineTo(x - r - 0.6, y);
    } else if (shape === "triangle") {
        ctx.moveTo(x, y - r - 0.4);
        ctx.lineTo(x + r + 0.4, y + r);
        ctx.lineTo(x - r - 0.4, y + r);
    } else if (shape === "square") {
        ctx.rect(x - r, y - r, r * 2, r * 2);
    } else if (shape === "hexagon") {
        for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i - Math.PI / 6;
            const px = x + Math.cos(a) * (r + 0.4);
            const py = y + Math.sin(a) * (r + 0.4);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
    } else if (shape === "chevron") {
        ctx.moveTo(x, y - r - 0.4);
        ctx.lineTo(x + r + 0.5, y + r * 0.4);
        ctx.lineTo(x, y - r * 0.1);
        ctx.lineTo(x - r - 0.5, y + r * 0.4);
    } else if (shape === "cross") {
        const w = r * 0.45;
        const l = r + 0.4;
        ctx.moveTo(x - w, y - l);
        ctx.lineTo(x + w, y - l);
        ctx.lineTo(x + w, y - w);
        ctx.lineTo(x + l, y - w);
        ctx.lineTo(x + l, y + w);
        ctx.lineTo(x + w, y + w);
        ctx.lineTo(x + w, y + l);
        ctx.lineTo(x - w, y + l);
        ctx.lineTo(x - w, y + w);
        ctx.lineTo(x - l, y + w);
        ctx.lineTo(x - l, y - w);
        ctx.lineTo(x - w, y - w);
    } else if (shape === "ring") {
        ctx.arc(x, y, r, 0, Math.PI * 2);
    } else {
        ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.closePath();
}

function house(ctx, x, y) {
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    for (const [dx, dy] of [[6, -1], [4, -1], [4, 4.5], [-4, 4.5], [-4, -1], [-6, -1]]) ctx.lineTo(x + dx, y + dy);
    ctx.closePath();
}

export function drawMark(ctx, { kind, faction, side = faction, colorIndex = null }, x, y, matchOrWorld = null, { shapeCues = true } = {}) {
    const palette = getTeamColors();
    const colorEntry = Number.isInteger(colorIndex) || matchOrWorld
        ? teamColorEntryOfSide(matchOrWorld, side, colorIndex)
        : null;
    ctx.fillStyle = colorEntry ? colorEntry.minimap : getUnitMinimapColor(faction);
    ctx.strokeStyle = OUTLINE;
    ctx.lineJoin = "round";
    if (kind === "small") {
        ctx.fillRect(x - 1, y - 1, 2, 2);
        return;
    }
    if (kind === "building") {
        ctx.beginPath();
        ctx.rect(x - 2.5, y - 2.5, 5, 5);
    } else if (kind === "hq") {
        house(ctx, x, y);
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = "#FFFFFF";
    } else {
        const shape = shapeCues
            ? (colorEntry?.shape ?? (palette[FACTION_IDS.indexOf(faction)] ?? NEUTRAL_COLOR).shape)
            : "circle";
        pip(ctx, shape, x, y, 2.4);
    }
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
}

/** A ring that closes in on the place, again and again; it stands still with reduced motion. */
export function drawPing(ctx, x, y, age, reducedMotion = false) {
    const t = reducedMotion ? 0.6 : (age * RINGS_PER_SECOND) % 1;
    for (const [color, width] of [[OUTLINE, 4], [getSignalColors()["signal-attack"], 2]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(x, y, 20 - 13 * t, 0, Math.PI * 2);
        ctx.stroke();
    }
}

/** An oil seep a selected rig can go to: a dark drop in a bright ring. */
export function drawSeep(ctx, x, y) {
    for (const [color, width] of [[OUTLINE, 5], [getSignalColors()["signal-move"], 2.5]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.stroke();
    }
}

/** A radio-intercept marker where the enemy gave an order (B08). */
export function drawRadioIntercept(ctx, x, y) {
    const color = getSignalColors()["signal-warning"] || "#fbbf24";
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
}

/** The words along the bottom of the map while a ping shows. */
export function drawSpottedLabel(ctx, size, text = SPOTTED_TEXT) {
    ctx.fillStyle = "rgba(11, 13, 16, 0.85)";
    ctx.fillRect(0, size - 20, size, 20);
    ctx.fillStyle = getSignalColors()["signal-attack"];
    ctx.font = `600 12px ${FONT_FAMILIES.ui}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, size / 2, size - 9.5);
}
