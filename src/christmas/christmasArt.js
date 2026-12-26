import * as PIXI from "pixi.js";
import { FIELD } from "./christmasRules.js";

/**
 * All the art for the Christmas mode, drawn in code. Side views face right.
 */
const RESOLUTION = 2;
const TAU = Math.PI * 2;
const RED = "#d3262e";
const FUR = "#b5713f";
const FUR_DARK = "#8a4f28";
const CREAM = "#f3dcb5";
const LIGHTS = ["#ff4d4d", "#ffd23f", "#3ddc84", "#4db8ff", "#ff8ad4"];
export const GROUND_COLOR = 0xc06a3c;

function texture(width, height, draw, resolution = RESOLUTION) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    const ctx = canvas.getContext("2d");
    ctx.scale(resolution, resolution);
    ctx.lineCap = ctx.lineJoin = "round";
    draw(ctx, width, height);
    return PIXI.Texture.from({ resource: canvas, resolution }, true);
}

function ellipse(ctx, x, y, rx, ry, color, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
    ctx.fill();
}

function line(ctx, points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

function shape(ctx, color, path) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
}

function box(ctx, x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

function drawHat(ctx) {
    shape(ctx, RED, "M4 19 Q8 2 21 3 Q31 4 34 14 L29 12 Q27 14 27 19 Z");
    box(ctx, 1, 17, 29, 7, 3.5, "#ffffff");
    ellipse(ctx, 34, 15, 4.2, 4.2, "#ffffff");
}

/** One kangaroo. `leap` runs from 0 (crouched on the ground) to 1 (stretched out mid-hop). */
function drawRoo(ctx, leap, leader) {
    const mix = (a, b) => a + (b - a) * leap;
    // Tail, then far legs, body, near legs
    ctx.strokeStyle = FUR_DARK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(30, 48);
    ctx.quadraticCurveTo(16, mix(62, 48), 3, mix(66, 38));
    ctx.stroke();
    line(ctx, [[36, 54], [mix(44, 28), mix(62, 64)], [mix(32, 16), mix(70, 66)], [mix(46, 8), mix(74, 71)]], FUR_DARK, 5);

    ellipse(ctx, 40, 45, 18, 12.5, FUR, -0.5);
    ellipse(ctx, 45, 48, 11, 7, CREAM, -0.6);
    line(ctx, [[50, 36], [60, 22]], FUR, 11);

    ellipse(ctx, 35, 51, 10, 9, FUR);
    line(ctx, [[36, 54], [mix(48, 34), mix(62, 66)], [mix(35, 22), mix(70, 69)], [mix(51, 13), mix(75, 75)]], FUR, 5.5);
    line(ctx, [[53, 38], [mix(60, 65), 44], [mix(57, 71), mix(49, 41)]], FUR, 4);

    // Head: ears, face, eye, nose
    ellipse(ctx, 59, 8, 3.2, 9, FUR_DARK, -0.35);
    ellipse(ctx, 65, 7, 3.2, 9, FUR, 0.1);
    ellipse(ctx, 65, 7, 1.5, 6, "#e8a58c", 0.1);
    ellipse(ctx, 66, 19, 9, 6.5, FUR, 0.2);
    ellipse(ctx, 73, 21, 6, 4.2, CREAM, 0.2);
    ellipse(ctx, 67, 16.5, 1.7, 1.9, "#23150c");
    if (leader) {
        ellipse(ctx, 79, 20.5, 6.5, 6.5, "rgba(255,60,60,.35)");
        ellipse(ctx, 79, 20.5, 3.6, 3.6, "#ff2b2b");
    } else {
        ellipse(ctx, 78, 20, 2.2, 2, "#23150c");
    }
    // Harness with a bell
    line(ctx, [[46, 30], [56, 41]], RED, 4);
    ellipse(ctx, 56, 42, 3, 3, "#ffd23f");
}

function drawSleigh(ctx) {
    // Sack of presents
    ellipse(ctx, 34, 44, 27, 27, "#7b5a34");
    ellipse(ctx, 30, 40, 20, 20, "#926d42");
    box(ctx, 16, 10, 16, 15, 2, "#2f9e5b");
    box(ctx, 22, 10, 4, 15, 0, "#ffd23f");
    box(ctx, 36, 6, 15, 18, 2, "#3b7dd8");
    box(ctx, 36, 13, 15, 4, 0, "#ffffff");
    // Surfboard strapped on
    ellipse(ctx, 12, 38, 6, 36, "#fff1c9", -0.18);
    line(ctx, [[6, 6], [18, 70]], "#1ea7a1", 2);

    // Santa: singlet, sunnies, one arm waving
    line(ctx, [[84, 44], [99, 34], [103, 18]], "#f0b48c", 7);
    ellipse(ctx, 80, 52, 17, 20, "#ffffff");
    ellipse(ctx, 80, 57, 17, 15, RED);
    ellipse(ctx, 82, 25, 13, 13, "#f0b48c");
    shape(ctx, "#ffffff", "M69 26 Q70 48 85 47 Q98 45 95 28 Q88 34 82 31 Q74 32 69 26 Z");
    box(ctx, 80, 20, 8, 6, 2, "#16181d");
    box(ctx, 89, 20, 7, 6, 2, "#16181d");
    line(ctx, [[70, 21], [90, 21]], "#16181d", 2);
    ctx.save();
    ctx.translate(100, -4);
    ctx.scale(-1, 1);
    drawHat(ctx);
    ctx.restore();

    // Sleigh body and runners
    shape(ctx, "#a8181f", "M4 50 Q30 58 62 56 Q98 58 108 40 Q122 36 124 48 Q124 80 92 84 L34 84 Q6 82 4 50 Z");
    line(ctx, [[8, 55], [40, 62], [78, 62], [112, 47]], "#ffd23f", 3);
    line(ctx, [[36, 84], [34, 95]], "#6b4a1d", 4);
    line(ctx, [[92, 84], [94, 95]], "#6b4a1d", 4);
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 4;
    ctx.stroke(new Path2D("M14 97 L112 97 Q132 96 130 82"));
    // Number plate
    box(ctx, 42, 67, 38, 13, 2, "#ffd23f");
    ctx.fillStyle = "#17301f";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("HO-HO", 61, 77);
}

const WRAPS = [["#2f9e5b", "#ffd23f"], [RED, "#ffffff"], ["#3b7dd8", "#ffd23f"], ["#8e4ec6", "#ffffff"]];

function drawPresent(ctx, wrap, ribbon) {
    ellipse(ctx, 24, 45, 20, 5, "rgba(60,20,5,.35)");
    box(ctx, 6, 18, 36, 27, 3, wrap);
    box(ctx, 3, 13, 42, 10, 3, wrap);
    ctx.fillStyle = "rgba(0,0,0,.16)";
    ctx.fillRect(6, 23, 36, 3);
    box(ctx, 21, 13, 7, 32, 0, ribbon);
    ellipse(ctx, 17, 9, 7, 4.5, ribbon, 0.5);
    ellipse(ctx, 32, 9, 7, 4.5, ribbon, -0.5);
    ellipse(ctx, 24.5, 11, 3.5, 3.5, ribbon);
}

function drawParachute(ctx) {
    for (const x of [6, 28, 52, 74]) line(ctx, [[x, 34], [40, 78]], "#fff8e7", 1.2);
    const colors = ["#1f8a4c", "#ffd23f", "#1f8a4c", "#ffd23f"];
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(40, 36, 38, 33, 0, Math.PI, TAU);
    ctx.clip();
    colors.forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(2 + i * 19, 0, 19, 40);
    });
    ctx.restore();
}

/** Top view of a teal ute facing right. */
function drawUte(ctx) {
    box(ctx, 4, 6, 72, 36, 8, "rgba(60,20,5,.3)");
    for (const [x, y] of [[12, 1], [54, 1], [12, 35], [54, 35]]) box(ctx, x, y, 15, 7, 2, "#1b1b1d");
    box(ctx, 3, 4, 74, 34, 8, "#17a398");
    box(ctx, 6, 8, 32, 26, 3, "#0b4a47"); // tray
    box(ctx, 9, 10, 11, 10, 2, "#2f9e5b");
    box(ctx, 13, 10, 3, 10, 0, "#ffd23f");
    box(ctx, 9, 22, 12, 10, 2, "#3b7dd8"); // esky
    box(ctx, 9, 22, 12, 4, 2, "#ffffff");
    ellipse(ctx, 30, 21, 5.5, 7, "#c9a070"); // the dog
    ellipse(ctx, 35, 21, 4, 4, "#e5c79a");
    box(ctx, 40, 7, 20, 28, 5, "#4fcfc2"); // roof
    box(ctx, 58, 9, 6, 24, 3, "#bfe9f5"); // windscreen
    box(ctx, 75, 6, 5, 30, 2, "#c9ced6"); // bull bar
    ellipse(ctx, 74, 10, 2.5, 3.5, "#fff3b0");
    ellipse(ctx, 74, 32, 2.5, 3.5, "#fff3b0");
}

/** Small repeatable random numbers so the scenery is the same every match. */
function scatter(seed) {
    let value = seed;
    return () => {
        value = (value * 16807) % 2147483647;
        return value / 2147483647;
    };
}

const TREES = [[70, 170, 1], [210, 95, 0.75], [1520, 200, 1.05], [1370, 90, 0.7], [60, 800, 0.95], [1535, 790, 1.1]];

function treeLights([x, y, size]) {
    return Array.from({ length: 9 }, (_, i) => ({
        x: x + (i - 4) * 17 * size,
        y: y - (92 + 16 * Math.sin(i * 1.3)) * size,
        color: LIGHTS[i % LIGHTS.length]
    }));
}

/** Positions of the coloured bulbs in the gum trees, for the mode to twinkle. */
export const BULBS = TREES.flatMap(treeLights);

function drawTree(ctx, tree) {
    const [x, y, size] = tree;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ellipse(ctx, 8, 4, 70, 14, "rgba(70,25,8,.35)");
    line(ctx, [[0, 2], [-4, -40], [6, -78]], "#e9ddcb", 14);
    line(ctx, [[-3, -38], [-34, -78]], "#e9ddcb", 8);
    line(ctx, [[2, -52], [38, -88]], "#d8c8b2", 8);
    line(ctx, [[4, -4], [1, -38]], "#c2ad93", 4);
    for (const [cx, cy, r, color] of [[-40, -96, 32, "#5d7d4a"], [40, -102, 34, "#567545"],
        [0, -118, 40, "#6b8f55"], [-18, -84, 24, "#6b8f55"], [24, -84, 24, "#7da064"]]) {
        ellipse(ctx, cx, cy, r, r * 0.72, color);
    }
    ctx.restore();
    line(ctx, treeLights(tree).map((bulb) => [bulb.x, bulb.y - 3]), "#26402c", 2);
}

function drawPool(ctx, x, y) {
    ellipse(ctx, x, y + 5, 108, 60, "rgba(70,25,8,.35)");
    ellipse(ctx, x, y, 104, 56, "#f1f5f7");
    ellipse(ctx, x, y, 92, 46, "#38bdd8");
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 3;
    for (const [dx, dy] of [[-45, -12], [20, 18], [38, -18]]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 13, 0.3, 2.4);
        ctx.stroke();
    }
    // Rubber ring
    ctx.strokeStyle = "#ff8ad4";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(x - 12, y + 4, 19, 14, 0, 0, TAU);
    ctx.stroke();
}

/** The rotary clothes line every backyard needs, with the washing out. */
function drawClothesLine(ctx, x, y) {
    ellipse(ctx, x, y + 4, 60, 12, "rgba(70,25,8,.3)");
    line(ctx, [[x, y], [x, y - 88]], "#9aa3ab", 6);
    for (const dx of [-68, -30, 34, 68]) line(ctx, [[x, y - 70], [x + dx, y - 92]], "#c4ccd3", 3);
    line(ctx, [[x - 68, y - 92], [x + 68, y - 92]], "#e8edf0", 2);
    box(ctx, x - 62, y - 91, 24, 30, 2, "#ffffff");
    box(ctx, x - 26, y - 91, 14, 24, 2, RED);
    box(ctx, x - 9, y - 91, 14, 24, 2, "#2f9e5b");
    shape(ctx, "#3b7dd8", `M${x + 18} ${y - 91} h34 v30 h-13 l-4 -14 l-4 14 h-13 Z`);
}

function drawBarbecue(ctx, x, y) {
    ellipse(ctx, x, y + 3, 46, 10, "rgba(70,25,8,.35)");
    for (const dx of [-28, 28]) line(ctx, [[x + dx, y], [x + dx, y - 32]], "#3b3f45", 5);
    box(ctx, x - 40, y - 48, 80, 18, 4, "#4a4f57");
    box(ctx, x - 36, y - 53, 72, 7, 2, "#23262b");
    for (let i = 0; i < 5; i++) line(ctx, [[x - 28 + i * 13, y - 53], [x - 21 + i * 13, y - 56]], "#a8512b", 5);
}

function drawGround(ctx, width, height) {
    const random = scatter(1225);
    ctx.fillStyle = "#c06a3c";
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 90; i++) {
        const color = i % 2 ? "rgba(214,130,80,.20)" : "rgba(150,70,35,.14)";
        const x = 120 + random() * (width - 240);
        ellipse(ctx, x, 60 + random() * (height - 120), 40 + random() * 80, 12 + random() * 26, color);
    }
    for (let i = 0; i < 700; i++) {
        ellipse(ctx, random() * width, random() * height, 1 + random() * 2, 1 + random(), random() < 0.5 ? "#97491f" : "#d98d5a");
    }
    for (let i = 0; i < 55; i++) {
        const x = 20 + random() * (width - 40);
        const y = 20 + random() * (height - 30);
        ellipse(ctx, x, y + 1, 15, 4, "rgba(70,25,8,.25)");
        for (let blade = -4; blade <= 4; blade++) {
            line(ctx, [[x + blade, y], [x + blade * 3.4, y - 15 + Math.abs(blade) * 1.8]], blade % 2 ? "#c9b465" : "#a3a052", 2);
        }
    }
    drawPool(ctx, 1290, 740);
    drawClothesLine(ctx, 330, 800);
    drawBarbecue(ctx, 1150, 190);
    for (const tree of TREES) drawTree(ctx, tree);
}

export const ROO_FRAMES = 6;

/** Draw every texture once per match. Call destroy() when the match ends. */
export function createChristmasArt() {
    const art = {
        ground: texture(FIELD.width, FIELD.height, drawGround),
        hat: texture(40, 26, drawHat),
        sleigh: texture(136, 114, (ctx) => {
            ctx.translate(0, 12);
            drawSleigh(ctx);
        }),
        parachute: texture(80, 80, drawParachute),
        ute: texture(82, 44, drawUte),
        shadow: texture(100, 24, (ctx) => ellipse(ctx, 50, 12, 50, 12, "rgba(60,20,5,.34)")),
        presents: WRAPS.map(([wrap, ribbon]) => texture(48, 52, (ctx) => drawPresent(ctx, wrap, ribbon))),
        roos: [],
        leaders: []
    };
    for (let i = 0; i < ROO_FRAMES; i++) {
        const leap = i / (ROO_FRAMES - 1);
        art.roos.push(texture(88, 80, (ctx) => drawRoo(ctx, leap, false)));
        art.leaders.push(texture(88, 80, (ctx) => drawRoo(ctx, leap, true)));
    }
    return art;
}

export function destroyChristmasArt(art) {
    for (const entry of Object.values(art).flat()) entry.destroy(true);
}
