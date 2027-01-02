/**
 * The marks on the radar map: a pip per unit in the shape of its side (DS22),
 * a square per building, a house for each headquarters, and the ring and label
 * that say an enemy was spotted. Sizes are CSS pixels on the map.
 */

import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { FACTION_IDS } from "../data/gameData.js";
import { areSidesEnemies } from "../ecs/combat/targeting.js";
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
    return building ? buildingMarkKind(building) : null;
}

function buildingMarkKind({ buildingType, isHeadquarters = buildingType === "hq", isWall = false }) {
    if (isHeadquarters) return "hq";
    return (isWall || SMALL_BUILDINGS.has(buildingType)) ? "small" : "building";
}

/**
 * Everything the map marks, lowest first: small parts, buildings, units, headquarters.
 * @param {(entity: Entity) => boolean} shows - whether the player may see it on the map
 * @param {((entity: Entity, at: {x: number, y: number}) => {x: number, y: number})|null} [locate] - optional displayed position override for units (e.g. magnetic anomaly jitter)
 * @param {object[]} [remembered] - buildings out of sight, as `BuildingMemory` last saw them (FW03)
 */
export function marksFor(entities, shows = () => true, locate = null, remembered = []) {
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
    for (const { type, isHeadquarters, isWall, x, y, faction, side, colorIndex } of remembered) {
        const kind = buildingMarkKind({ buildingType: type, isHeadquarters, isWall });
        layers[kind].push({ kind, x, y, faction, side, colorIndex });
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

/** Buildings: a square for one's own and friends, one on its corner for an enemy, a disc for towns and others without a side. */
function buildingShape(ctx, relation, x, y) {
    ctx.beginPath();
    if (relation === "hostile") {
        ctx.moveTo(x, y - 3.8);
        ctx.lineTo(x + 3.8, y);
        ctx.lineTo(x, y + 3.8);
        ctx.lineTo(x - 3.8, y);
        ctx.closePath();
    } else if (relation === "neutral") {
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
    } else {
        ctx.rect(x - 2.5, y - 2.5, 5, 5);
    }
}

/** `viewer`: the side that looks at the map, for the shape of buildings. */
export function drawMark(ctx, { kind, faction, side = faction, colorIndex = null }, x, y, matchOrWorld = null, { shapeCues = true, viewer = null } = {}) {
    const palette = getTeamColors();
    const colorEntry = Number.isInteger(colorIndex) || matchOrWorld
        ? teamColorEntryOfSide(matchOrWorld, side, colorIndex)
        : null;
    ctx.fillStyle = colorEntry ? colorEntry.minimap : getUnitMinimapColor(faction);
    ctx.strokeStyle = OUTLINE;
    ctx.lineJoin = "round";
    if (kind === "small") {
        const color = ctx.fillStyle;
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(x - 1.75, y - 1.75, 3.5, 3.5);
        ctx.fillStyle = color;
        ctx.fillRect(x - 1, y - 1, 2, 2);
        return;
    }
    if (kind === "building") {
        const isNobodys = !side || side === "neutral";
        buildingShape(ctx, isNobodys ? "neutral" : viewer && shapeCues && areSidesEnemies(viewer, side, matchOrWorld) ? "hostile" : "allied", x, y);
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

/**
 * Night-time glow entries for rival lit bases and towns (B12).
 * Visible on every rival's map at night even outside direct ground sight;
 * disappears immediately when lights are switched off, unpowered, or by day.
 */
export function rivalLitGlowsFor(world, { viewerSides = [] } = {}) {
    const lighting = world?.dayNight?.lighting;
    if (!lighting?.clock || lighting.clock.sunlight >= 1 || !Array.isArray(lighting.sources) || lighting.sources.length === 0) {
        return [];
    }
    const viewers = new Set((viewerSides || []).filter(Boolean));
    const tileSize = lighting.tileSize || 48;
    const darkness = 1 - lighting.clock.sunlight;
    const clusterDistPx = 14 * tileSize;

    const clusters = [];
    const towns = [];

    for (const src of lighting.sources) {
        if (!src || (src.kind !== "base" && src.kind !== "town")) continue;
        if (src.faction && viewers.has(src.faction)) continue;
        const intensity = Number.isFinite(src.intensity) ? src.intensity : 0.9;
        if (intensity <= 0.05) continue;
        const radiusPx = Math.max(1, Number(src.radius) || 4) * tileSize;

        if (src.kind === "town") {
            towns.push({
                kind: "town",
                faction: src.faction ?? null,
                x: src.x,
                y: src.y,
                radiusPx,
                alpha: Math.max(0.18, Math.min(0.55, darkness * intensity * 0.52))
            });
            continue;
        }

        const existing = clusters.find((c) => {
            if (c.faction !== src.faction) return false;
            if (src.baseClusterId !== null && src.baseClusterId !== undefined && c.baseClusterId === src.baseClusterId) {
                return true;
            }
            return Math.hypot(c.x - src.x, c.y - src.y) <= clusterDistPx;
        });

        if (existing) {
            const count = existing.count;
            existing.x = (existing.x * count + src.x) / (count + 1);
            existing.y = (existing.y * count + src.y) / (count + 1);
            existing.count = count + 1;
            existing.maxIntensity = Math.max(existing.maxIntensity, intensity);
            existing.points.push({ x: src.x, y: src.y, radiusPx });
        } else {
            clusters.push({
                kind: "base",
                faction: src.faction ?? null,
                baseClusterId: src.baseClusterId ?? null,
                x: src.x,
                y: src.y,
                count: 1,
                maxIntensity: intensity,
                points: [{ x: src.x, y: src.y, radiusPx }]
            });
        }
    }

    const glows = clusters.map((c) => {
        let maxExtentPx = 0;
        for (const p of c.points) {
            const ext = Math.hypot(p.x - c.x, p.y - c.y) + p.radiusPx;
            if (ext > maxExtentPx) maxExtentPx = ext;
        }
        return {
            kind: "base",
            faction: c.faction,
            x: c.x,
            y: c.y,
            radiusPx: maxExtentPx,
            alpha: Math.max(0.18, Math.min(0.55, darkness * c.maxIntensity * 0.55))
        };
    });

    return [...glows, ...towns];
}

/** Draw a soft warm radial glow behind unit/building marks on the minimap or big map (B12). */
export function drawLitGlow(ctx, glow, x, y, mapRadiusPx = 10) {
    const r = Math.max(6, Number(mapRadiusPx) || 10);
    const alpha = Math.max(0.05, Math.min(0.85, Number(glow?.alpha) || 0.35));
    ctx.save();
    if (typeof ctx.createRadialGradient === "function") {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(255, 206, 120, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(255, 178, 82, ${(alpha * 0.45).toFixed(3)})`);
        grad.addColorStop(1, "rgba(255, 170, 72, 0)");
        ctx.fillStyle = grad;
    } else {
        ctx.fillStyle = `rgba(255, 196, 104, ${(alpha * 0.55).toFixed(3)})`;
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
