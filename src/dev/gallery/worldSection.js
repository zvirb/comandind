import * as PIXI from "pixi.js";
import { TILE, pixiTextStyle } from "../../theme/index.js";
import { el } from "../../ui/kit/controls.js";
import * as overlay from "../../ui/kit/worldOverlays.js";
import { drawBuilding, drawUnit } from "./blockouts.js";
import { drawGround } from "./terrainArt.js";
import { animate, art, figure } from "./helpers.js";

/**
 * A ground canvas with a PixiJS layer on top, so the overlays shown are the
 * ones the game draws. draw(graphics, labels, now, under) runs each frame, or
 * once. `units(ctx)` paints the sprites that sit between `under` and the rest.
 */
function pixiStage(width, height, ground, draw, live, stops, units = () => {}) {
    const box = el("div", { style: `position:relative;width:${width}px;height:${height}px` }, art(width, height, ground));
    const app = new PIXI.Application();
    let stopped = false;
    stops.push(() => { stopped = true; });
    app.init({ width, height, backgroundAlpha: 0, antialias: true, resolution: 2, autoDensity: true, autoStart: false, preference: "webgl" }).then(() => {
        const destroy = () => app.destroy({ removeView: true }, { children: true });
        if (stopped) return destroy(); // the reader has already moved on
        const under = app.stage.addChild(new PIXI.Graphics());
        const sprites = app.stage.addChild(PIXI.Sprite.from(art(width, height, units), true));
        sprites.scale.set(0.5); // art() draws at 2x
        const g = app.stage.addChild(new PIXI.Graphics());
        const labels = app.stage.addChild(new PIXI.Container());
        const frame = (now) => {
            under.clear();
            g.clear();
            labels.removeChildren().forEach((child) => child.destroy());
            draw(g, labels, now, under);
            app.render();
        };
        frame(300);
        stops.push(live ? animate(frame) : () => {}, destroy);
        app.canvas.style.cssText += "position:absolute;left:0;top:0";
        box.append(app.canvas);
    });
    return box;
}

function text(labels, value, x, y, style = pixiTextStyle("font-micro"), anchor = 0.5) {
    const node = labels.addChild(new PIXI.Text({ text: value, style }));
    node.anchor.set(anchor, 0.5);
    node.position.set(Math.round(x), Math.round(y));
}

const UNITS = [["rifle", "infantry"], ["scout", "light"], ["main-tank", "medium"], ["heavy-tank", "heavy"], ["air", "air"], ["bomber", "bomber"]];

function selection(body, view) {
    const stops = [];
    const [w, h] = [860, 420];
    const x = (i) => 80 + i * 135;
    const biomes = ["temperate", "winter"];
    for (const biome of biomes) {
        body.append(figure(pixiStage(w, h, (ctx) => {
            drawGround(ctx, w, h, biome);
            drawBuilding(ctx, 560, 230, "power", 2, 2, view.faction);
            drawBuilding(ctx, 720, 260, "turret", 1, 1, view.faction, { team: 1 });
        }, (g, labels, now, under) => {
            UNITS.forEach(([, size], i) => {
                overlay.drawSelectionRing(under, x(i), 90 + (i > 3 ? 20 : 0), size);
                overlay.drawHealthBar(g, x(i), 90, size, [1, 0.8, 0.55, 0.4, 0.22, 0.1][i]);
                text(labels, size, x(i), 142);
            });
            ["hover", "enemy", "ally"].forEach((mode, i) => {
                overlay.drawSelectionRing(under, x(i), 220, "medium", mode);
                text(labels, mode, x(i), 262);
            });
            for (let i = 0; i < 5; i++) {
                const cx = 80 + i * 95;
                overlay.drawSelectionRing(under, cx, 350, "medium");
                overlay.drawHealthBar(g, cx, 350, "medium", 1);
                overlay.drawRankPips(g, cx + 34, 366, i + 1);
                overlay.drawGroupPlate(g, cx - 28, 318);
                text(labels, String(i + 1), cx - 28, 318, pixiTextStyle("font-micro", { halo: false }));
                text(labels, `rank ${i + 1}`, cx, 396);
            }
            overlay.drawBuildingBrackets(g, 560, 230, 2, 2);
            overlay.drawBar(g, 608, 190, 69, 5, 0.7);
            overlay.drawBuildingBrackets(g, 720, 260, 1, 1, "enemy");
            overlay.drawBar(g, 744, 234, 35, 5, 0.2);
        }, false, stops, (ctx) => {
            UNITS.forEach(([role], i) => { drawUnit(ctx, x(i), 90, role, view.faction); });
            ["main-tank", "main-tank", "main-tank"].forEach((role, i) => drawUnit(ctx, x(i), 220, role, view.faction, { team: i }));
            for (let i = 0; i < 5; i++) drawUnit(ctx, 80 + i * 95, 350, "main-tank", view.faction);
        }), biome));
    }
    return () => stops.forEach((stop) => stop());
}

function feedback(body, view) {
    const stops = [];
    const still = view.reducedMotion;
    const [w, h] = [920, 640];
    body.append(figure(pixiStage(w, h, (ctx) => {
        drawGround(ctx, w, h, "temperate", (x, y) => x > 12 && y > 6);
        drawUnit(ctx, 60, 200, "scout", view.faction);
        drawUnit(ctx, 290, 76, "main-tank", view.faction, { team: 1 });
        drawBuilding(ctx, 440, 100, "power", 2, 2, view.faction);
        ctx.globalAlpha = 0.72;
        drawBuilding(ctx, 48, 384, "power", 2, 2, view.faction);
        drawBuilding(ctx, 240, 384, "power", 2, 2, view.faction);
        ctx.globalAlpha = 1;
        drawUnit(ctx, 672, 420, "artillery", view.faction, { scale: 0.8 });
    }, (g, labels, now) => {
        const at = (kind) => overlay.markerProgress(kind, now % 1400, still);
        const move = at("move");
        const attack = at("attack");
        if (!move.done || still) overlay.drawMoveMarker(g, 90, 80, move.size, still ? 1 : 1 - move.t * 0.6);
        if (!attack.done || still) overlay.drawAttackMarker(g, 290, 76, 28, attack.size, still ? 1 : 1 - attack.t * 0.5);
        text(labels, "move", 90, 124);
        text(labels, "attack", 290, 124);
        const flow = still ? 0 : now / 40;
        overlay.drawOrderPath(g, [[60, 200], [160, 260], [270, 190], [370, 250]], { offset: flow });
        overlay.drawMoveMarker(g, 370, 250, 0.8);
        text(labels, "route with stops", 210, 284);
        overlay.drawOrderPath(g, [[488, 196], [600, 262]], { kind: "rally", offset: flow });
        overlay.drawRallyFlag(g, 600, 262);
        text(labels, "rally point", 540, 284);
        overlay.drawPlacementGrid(g, 48, 384, [[true, true], [true, true]]);
        overlay.drawPlacementGrid(g, 240, 384, [[true, false], [true, false]]);
        text(labels, "can build", 96, 500);
        text(labels, "blocked on the right", 288, 500);
        const [cx, cy] = [672, 420];
        overlay.drawRangeCircle(g, cx, cy, 4, "weapon");
        overlay.drawRangeCircle(g, cx, cy, 1.5, "minimum");
        overlay.drawRangeCircle(g, cx, cy, 3, "sight");
        text(labels, "weapon range", cx, cy - 4 * TILE - 10);
        text(labels, "sight", cx, cy - 3 * TILE - 10);
        text(labels, "too close", cx, cy + 1.5 * TILE + 12);
    }, !still, stops), "Order markers, routes, rally point, placement and ranges. Ranges here are shorter than in the game, to fit."));
    return () => stops.forEach((stop) => stop());
}

export const sections = {
    selection: { title: "Selection and health", row: "DS11", render: selection },
    feedback: { title: "World feedback", row: "DS12", render: feedback }
};
