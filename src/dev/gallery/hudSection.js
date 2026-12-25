import { BUILD_TABS, TEAM_COLORS, hudLayout } from "../../theme/index.js";
import { button, el, icon, tabs } from "../../ui/kit/controls.js";
import { cameo } from "../../ui/kit/cameo.js";
import { cameoArt } from "./cameoArt.js";
import { drawBuilding, drawUnit } from "./blockouts.js";
import { drawCrystals, drawGround, drawScene } from "./terrainArt.js";
import { art, figure } from "./helpers.js";

const at = ({ x, y, width, height }, extra = "") => `left:${x}px;top:${y}px;width:${width}px;height:${height}px;${extra}`;

const VEHICLES = [
    ["builder", "Builder vehicle", 1500, { hotkey: "Q" }], ["harvester", "Harvester", 1000, { hotkey: "W" }], ["scout", "Scout vehicle", 350, { hotkey: "E", ready: true }],
    ["apc", "Armoured transport", 600, { hotkey: "A" }], ["light-tank", "Light tank", 600, { hotkey: "S" }], ["main-tank", "Main battle tank", 900, { hotkey: "D", progress: 0.62, queue: 3 }],
    ["aa", "Anti-air vehicle", 700, { hotkey: "Z", progress: 0.2, held: true }], ["artillery", "Artillery", 800, { hotkey: "X", credits: 500 }], ["special-1", "Signature unit 1", 1200, { unlocked: false, needs: "tech" }],
    ["special-2", "Signature unit 2", 1100, { unlocked: false, needs: "tech" }], ["heavy-tank", "Heavy assault tank", 1700, { unlocked: false, needs: "tech" }]
];

const ORDERS = [["move", "Move", "M"], ["attack", "Attack-move", "A"], ["guard", "Guard", "G"], ["stop", "Stop", "S"], ["deploy", "Deploy", "D"], ["repair", "Go to repair", "R"], ["capture", "Capture", "C"]];

/** The minimap, drawn with a different shape per team (DS22). */
function minimap(size) {
    return art(size, size, (ctx) => {
        ctx.save();
        ctx.scale(size / 480, size / 480);
        drawGround(ctx, 480, 480, "temperate", (x, y) => (x * 3 + y * 5) % 7 < 3);
        for (const [x, y] of [[120, 300], [330, 130]]) drawCrystals(ctx, x, y, false, 1, 2);
        ctx.restore();
        const pip = (x, y, team) => {
            const { minimap: color, shape } = TEAM_COLORS[team];
            ctx.fillStyle = color;
            ctx.strokeStyle = "#0B0D10";
            ctx.beginPath();
            if (shape === "circle") ctx.arc(x, y, 3.2, 0, 7);
            else { ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); }
            ctx.stroke();
            ctx.fill();
        };
        for (const [x, y] of [[0.2, 0.75], [0.27, 0.7], [0.3, 0.8], [0.42, 0.6]]) pip(x * size, y * size, 0);
        for (const [x, y] of [[0.75, 0.2], [0.8, 0.28], [0.62, 0.35]]) pip(x * size, y * size, 1);
        ctx.fillStyle = "#0B0D10";
        ctx.fillRect(size * 0.5, 0, size * 0.5, size * 0.1);
        ctx.strokeStyle = "#F8FAFC";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(size * 0.22, size * 0.5, size * 0.32, size * 0.2);
    });
}

function battlefield(width, height, faction) {
    return art(width, height, (ctx) => {
        drawScene(ctx, width, height);
        const [cx, cy] = [width * 0.42, height * 0.5];
        drawBuilding(ctx, cx - 300, cy - 150, "hq", 3, 3, faction);
        drawBuilding(ctx, cx - 120, cy - 170, "power", 2, 2, faction);
        drawBuilding(ctx, cx + 20, cy - 120, "turret", 1, 1, faction);
        for (const [x, y, s] of [[-60, 40, 1], [-10, 70, 2], [-90, 90, 3]]) drawCrystals(ctx, cx + x, cy + y, false, 1, s);
        [[130, -20], [190, 20], [130, 60], [200, 90]].forEach(([x, y]) => drawUnit(ctx, cx + x, cy + y, "main-tank", faction));
        drawUnit(ctx, cx - 140, cy + 70, "harvester", faction);
        [[330, -70], [370, -30]].forEach(([x, y]) => drawUnit(ctx, cx + x, cy + y, "scout", "factionB", { team: 1 }));
    }, "art world-art");
}

const stat = (label, ...nodes) => el("div", {}, el("span", { class: "font-micro" }, label), ...nodes);

/** The whole in-game screen at one window size, placed by hudLayout(). */
export function hudScreen(width, height, { faction, scale }) {
    const l = hudLayout(width, height, scale);
    const cameoWidth = `--cameo-width:${l.cameo.width}px;grid-template-columns:repeat(${l.cameo.columns}, ${l.cameo.width}px);gap:${l.cameo.gap}px;`;
    return el("div", { class: "mock__screen", style: `width:${width}px;height:${height}px` },
        battlefield(width, height, faction),
        el("div", { class: "at hud-bar", style: at(l.topBar) },
            stat("Credits", icon("credits"), el("span", { class: "font-counter-lg", style: "color:var(--status-credits)" }, "4,250")),
            stat("Power", icon("power"), el("span", { class: "font-counter-lg" }, "140 / 90"), el("span", { class: "ui-gauge" }, el("i", { style: "width:64%" }), el("b", { style: "left:64%" }))),
            stat("Upkeep", el("span", { class: "font-counter-lg" }, "85%"), el("span", { class: "ui-badge ui-badge--warn" }, "32 army")),
            stat("Time", el("span", { class: "font-counter-lg" }, "08:42")),
            el("div", { style: "margin-left:auto" }, button({ label: "Menu" }))),
        el("div", { class: "at hud-side", style: at(l.sidebar) }),
        el("div", { class: "at hud-well", style: at(l.minimap) }, minimap(l.minimap.width)),
        el("div", { class: "at hud-tools", style: at(l.tools) }, [["repair", "Repair mode"], ["sell", "Sell mode"], ["power", "Power on or off"], ["capture", "Rally point"]].map(([id, label]) => button({ label, iconId: id, iconOnly: true }))),
        el("div", { class: "at", style: at(l.tabs) }, tabs({ label: "Build", items: BUILD_TABS.map((t) => ({ ...t, ready: t.id === "vehicle" })), selected: "vehicle" })),
        el("div", { class: "at hud-grid", style: at(l.grid, cameoWidth) }, VEHICLES.map(([role, name, cost, item]) => cameo({ name, cost, drawArt: cameoArt(role, faction), ...item }))),
        el("div", { class: "at hud-alerts", style: at(l.alerts) },
            el("button", { class: "ui-alert ui-alert--bad" }, icon("attack"), "Harvester under attack", el("time", {}, "08:39")),
            el("button", { class: "ui-alert ui-alert--good" }, icon("deploy"), "Scout vehicle ready", el("time", {}, "08:31"))),
        el("div", { class: "at hud-banner", style: at(l.banner) }, el("div", {}, el("div", { class: "font-heading" }, "Superweapon detected"), el("span", { class: "font-caption" }, "Click to see where"))),
        el("section", { class: "at ui-panel hud-select", style: at(l.selection) },
            el("div", { class: "hud-well", style: `width:${Math.round(120 * scale)}px;flex:none` }, art(120, 90, (ctx) => { ctx.scale(120 / 144, 90 / 108); cameoArt("main-tank", faction)(ctx, 144, 108); })),
            el("div", {}, el("div", { class: "font-heading" }, "4 × Main battle tank"),
                el("dl", { class: "font-caption" }, el("dt", {}, "Health"), el("dd", { class: "font-counter-sm" }, "1,540/1,840"), el("dt", {}, "Rank"), el("dd", {}, "2 veterans"), el("dt", {}, "Learned"), el("dd", {}, "Keeps its distance"))),
            el("div", { class: "hud-orders" }, ORDERS.map(([id, label, key]) => { const b = button({ label: `${label} (${key})`, iconId: id, iconOnly: true }); b.append(el("kbd", {}, key)); return b; }))));
}

/** Fit a screen of a real size into the page. */
export function mock(screen, width, height, shown) {
    const zoom = shown / width;
    screen.style.transform = `scale(${zoom})`;
    return el("div", { class: "mock", style: `width:${shown}px;height:${Math.round(height * zoom)}px` }, screen);
}

function hud(body, view) {
    for (const [w, h, shown] of [[1280, 720, 1040], [1920, 1080, 1040], [2560, 1080, 1040]]) {
        body.append(figure(mock(hudScreen(w, h, view), w, h, Math.min(shown, view.maxWidth)), `${w} x ${h} at ${view.scale * 100}% interface size`));
    }
}

export const sections = { hud: { title: "HUD layout", row: "DS09", render: hud } };
