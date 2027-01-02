/**
 * Deterministic Canvas2D generator for GV16 soldier gas badges (`n-gas-badges`,
 * `32x32`) and period 1950s soldier gas reactions (`n-gas-soldier`, `48x48`):
 *  - Badges: `mask-on`, `coughing`, `choking-alert`
 *  - Reactions: `mask-on`, `coughing`, `choking`, `stumbling`, `falling`,
 *    `crawling`, `carried-away` (two comrades carrying a stricken soldier).
 *
 * STRICT RULES:
 *  - Period 1950s look (olive-slate field coat, steel helmet, canister mask).
 *  - ZERO blood / zero bright crimson pixels anywhere.
 *  - Pure deterministic (zero DOM, zero Math.random()).
 */

const OUTLINE = "#14181C";
const HELMET = "#5C6854";
const HELMET_HI = "#7D8B72";
const COAT = "#4F5948";
const COAT_HI = "#6B7761";
const COAT_SHADE = "#343B2F";
const SKIN = "#D2AF90";
const SKIN_SHADE = "#B08A6C";
const BOOTS = "#25292E";
const WEBBING = "#6E5A3E";
const RIFLE = "#3A3F45";
const STOCK = "#6B4E34";
const MASK_RUBBER = "#39403A";
const MASK_LENS = "#A8C6DA"; // pale blue-grey glass lens, zero green
const GAS_PUFF = "#B4CADE"; // pale blue-grey Cherenkovite cough puff, zero green

function drawLimb(ctx, x0, y0, x1, y1, width, color) {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = width + 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
}

function drawHelmetedHead(ctx, hx, hy, { mask = false, tilt = 0, r = 4.2 } = {}) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(tilt);

    // Face / neck
    ctx.fillStyle = mask ? MASK_RUBBER : SKIN;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(0, 0.8, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (mask) {
        // 1950s dual-lens canister gas mask
        ctx.fillStyle = MASK_LENS;
        ctx.beginPath();
        ctx.arc(-1.6, 0.6, 1.15, 0, Math.PI * 2);
        ctx.arc(1.7, 0.6, 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#525C54";
        ctx.beginPath();
        ctx.roundRect(-1.4, 2.2, 2.8, 2.6, 0.8);
        ctx.fill();
        ctx.stroke();
    } else {
        // Subtle shaded jaw
        ctx.fillStyle = SKIN_SHADE;
        ctx.fillRect(-1.5, 1.8, 3.0, 1.5);
    }

    // Steel helmet dome (upper-left highlight DS13)
    ctx.fillStyle = HELMET;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(0, -0.5, r * 1.08, Math.PI, Math.PI * 2, false);
    ctx.lineTo(r * 1.28, -0.1);
    ctx.lineTo(-r * 1.28, -0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = HELMET_HI;
    ctx.beginPath();
    ctx.arc(-1.4, -2.0, r * 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawGroundShadow(ctx, cx, cy, rx, ry, alpha = 0.42) {
    ctx.save();
    ctx.fillStyle = `rgba(10, 14, 18, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawCoughPuff(ctx, x, y, phase, maxR = 4.8) {
    for (let i = 0; i < 3; i++) {
        const life = (phase + i / 3) % 1;
        const px = x + life * 8.5 + i * 0.9;
        const py = y - life * 4.5 + Math.sin(life * 5) * 1.2;
        const r = 1.4 + life * maxR;
        const a = (1 - life) * 0.52;
        if (a <= 0.02) continue;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = GAS_PUFF;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function drawStandingTorso(ctx, cx, cy, lean = 0, { mask = false, leftHand = null, rightHand = null, leftFoot = [-3.5, 11], rightFoot = [3.5, 11], rifle = false } = {}) {
    ctx.save();
    ctx.translate(cx, cy);

    // Legs
    drawLimb(ctx, -2.2, 3, leftFoot[0], leftFoot[1], 3.1, COAT_SHADE);
    drawLimb(ctx, 2.2, 3, rightFoot[0], rightFoot[1], 3.1, COAT);
    // Boots
    ctx.fillStyle = BOOTS;
    ctx.fillRect(leftFoot[0] - 2.1, leftFoot[1] - 0.8, 4.4, 2.6);
    ctx.fillRect(rightFoot[0] - 2.1, rightFoot[1] - 0.8, 4.4, 2.6);

    // Torso tilted forward/sideways
    ctx.save();
    ctx.rotate(lean);
    ctx.fillStyle = COAT;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-4.8, -9, 9.6, 12.5, 2.2);
    ctx.fill();
    ctx.stroke();

    // Upper-left coat lit fold + webbing belt
    ctx.fillStyle = COAT_HI;
    ctx.fillRect(-3.8, -8, 4.0, 9.5);
    ctx.fillStyle = WEBBING;
    ctx.fillRect(-4.8, -0.5, 9.6, 2.2);

    if (rifle) {
        ctx.strokeStyle = STOCK;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-2, -1);
        ctx.lineTo(10, -8);
        ctx.stroke();
        ctx.strokeStyle = RIFLE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(4, -4.5);
        ctx.lineTo(13, -10.5);
        ctx.stroke();
    }

    // Arms
    const lh = leftHand || [-6.2, -1.5];
    const rh = rightHand || [6.2, -1.5];
    drawLimb(ctx, -4.2, -7.2, lh[0], lh[1], 2.5, COAT_HI);
    drawLimb(ctx, 4.2, -7.2, rh[0], rh[1], 2.5, COAT);
    ctx.fillStyle = SKIN;
    ctx.beginPath();
    ctx.arc(lh[0], lh[1], 1.4, 0, Math.PI * 2);
    ctx.arc(rh[0], rh[1], 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Head
    drawHelmetedHead(ctx, 0.4, -12.6, { mask, tilt: lean * 0.4 });
    ctx.restore();
    ctx.restore();
}

/**
 * Draw one frame of `n-gas-badges` (`32x32` overhead icons, zero blood).
 *  - `mask-on`: 1950s canister gas mask emblem in circular slate plaque
 *  - `coughing`: pulsing pale blue-grey cough cloud + motion arcs
 *  - `choking-alert`: crisp amber-gold breathing alert triangle (DS22, no red blood)
 */
export function drawGasBadge(ctx, { animation = "mask-on", frame = 0, frames = 4, width = 32, height = 32 } = {}) {
    const idx = ((frame % frames) + frames) % frames;
    const phase = idx / Math.max(1, frames);
    const pulse = 1 + 0.075 * Math.cos(phase * Math.PI * 2);
    const cx = width * 0.5;
    const cy = height * 0.5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);

    if (animation === "mask-on") {
        // Round dark steel medallion badge with pale blue-grey ring
        ctx.fillStyle = "#1E262E";
        ctx.strokeStyle = "#8EAEC4";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp gas mask silhouette inside
        ctx.fillStyle = "#C8DAE8";
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(0, -1, 6.2, 7.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Dual circular lenses
        ctx.fillStyle = "#2A3E52";
        ctx.beginPath();
        ctx.arc(-2.6, -2.1, 2.0, 0, Math.PI * 2);
        ctx.arc(2.6, -2.1, 2.0, 0, Math.PI * 2);
        ctx.fill();

        // Filter canister snout
        ctx.fillStyle = "#52606C";
        ctx.beginPath();
        ctx.roundRect(-2.6, 2.2, 5.2, 4.4, 1.0);
        ctx.fill();
        ctx.stroke();
    } else if (animation === "coughing") {
        // Rounded slate diamond/circle badge + pulsing pale blue-grey cough puffs
        ctx.fillStyle = "#1E262E";
        ctx.strokeStyle = "#B4CADE";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Simple profile face + bursting pale vapour puffs
        ctx.fillStyle = "#E4EEF6";
        ctx.beginPath();
        ctx.arc(-3.5, -1, 4.2, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 3; i++) {
            const d = (phase + i * 0.33) % 1;
            const px = 1.2 + d * 6.5;
            const py = 0.5 + (i - 1) * (1.8 + d * 2.5);
            ctx.globalAlpha = Math.max(0.25, 1 - d * 0.65);
            ctx.fillStyle = GAS_PUFF;
            ctx.beginPath();
            ctx.arc(px, py, 1.6 + d * 2.0, 0, Math.PI * 2);
            ctx.fill();
        }
    } else {
        // `choking-alert`: amber-gold warning triangle (high contrast in greyscale)
        ctx.fillStyle = "#2A2416";
        ctx.strokeStyle = "#E6A817";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, -11.5);
        ctx.lineTo(11.5, 9.5);
        ctx.lineTo(-11.5, 9.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Exclamation mark inside
        ctx.fillStyle = "#F5C64D";
        ctx.beginPath();
        ctx.roundRect(-1.5, -5.2, 3.0, 7.6, 1.0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 5.2, 1.7, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

/**
 * Draw one frame of `n-gas-soldier` (`48x48`, 1950s infantry, ZERO blood).
 */
export function drawGasSoldier(ctx, { animation = "mask-on", frame = 0, frames = 6, width = 48, height = 48 } = {}) {
    const idx = ((frame % frames) + frames) % frames;
    const phase = idx / Math.max(1, frames);
    const t = frames > 1 ? idx / (frames - 1) : 0;
    const theta = phase * Math.PI * 2;
    const cx = width * 0.5;
    const groundY = height - 8;

    ctx.save();
    if (animation === "mask-on") {
        // Steady masked soldier breathing gently with rifle at ready
        const bob = Math.sin(theta) * 0.9;
        drawGroundShadow(ctx, cx, groundY, 10, 3.6);
        drawStandingTorso(ctx, cx, groundY - 12 + bob, 0.04, {
            mask: true,
            rifle: true,
            leftHand: [2.5, -3.5],
            rightHand: [6.8, -5.5]
        });
    } else if (animation === "coughing") {
        // Hunches slightly forward, raises hand to mouth, coughs pale blue-grey vapour
        const spasm = Math.sin(theta) * 0.5 + 0.5;
        drawGroundShadow(ctx, cx, groundY, 10.5, 3.6);
        drawStandingTorso(ctx, cx - 1, groundY - 11.5 + spasm * 1.4, 0.16 + spasm * 0.18, {
            mask: false,
            leftHand: [-5.5, 0.5],
            rightHand: [2.0, -10.8]
        });
        drawCoughPuff(ctx, cx + 6, groundY - 22 + spasm * 2.0, phase, 4.4);
    } else if (animation === "choking") {
        // Bent double, both hands clutching throat/collar, knees buckling
        const heave = Math.sin(theta) * 0.5 + 0.5;
        drawGroundShadow(ctx, cx, groundY, 11.5, 3.8);
        drawStandingTorso(ctx, cx, groundY - 10 + heave * 2.4, 0.28 + heave * 0.22, {
            mask: false,
            leftHand: [-1.8, -10.4],
            rightHand: [2.2, -10.4],
            leftFoot: [-4.6, 10],
            rightFoot: [4.6, 9]
        });
        drawCoughPuff(ctx, cx + 7, groundY - 18 + heave * 2.0, (phase + 0.3) % 1, 3.6);
    } else if (animation === "stumbling") {
        // Side-to-side drunken lurch, knees wide, rifle dipping
        const sway = Math.sin(theta);
        drawGroundShadow(ctx, cx + sway * 3, groundY, 11, 3.6);
        drawStandingTorso(ctx, cx + sway * 3.5, groundY - 11 + Math.abs(sway) * 1.6, sway * 0.28, {
            mask: false,
            rifle: true,
            leftHand: [-7.5, -3 + sway * 2],
            rightHand: [6.8, -1.5 - sway * 2],
            leftFoot: [-5 + sway * 2.5, 11],
            rightFoot: [5 - sway * 2, 10.5]
        });
    } else if (animation === "falling") {
        // Drops to knee (t=0.4) then pitches forward onto elbows (t=1.0), ZERO blood
        const drop = Math.min(1, t * 1.15);
        const shadowRx = 10 + drop * 7;
        drawGroundShadow(ctx, cx + drop * 3, groundY, shadowRx, 3.8 + drop * 0.8);
        if (drop < 0.55) {
            const p = drop / 0.55;
            drawStandingTorso(ctx, cx + p * 2, groundY - 11.5 + p * 6.5, p * 0.55, {
                mask: false,
                leftHand: [-3, -2 + p * 5],
                rightHand: [5, -1 + p * 6],
                leftFoot: [-4.5, 10 - p * 4],
                rightFoot: [4.5, 10 - p * 3]
            });
        } else {
            const p = (drop - 0.55) / 0.45;
            const py = groundY - 5 + p * 3;
            // Kneeling/prone soldier silhouette
            drawLimb(ctx, cx - 10, py, cx - 1, py - 2 + p * 2, 4.0, COAT_SHADE);
            ctx.fillStyle = BOOTS;
            ctx.fillRect(cx - 13, py - 2, 4, 3.2);
            ctx.save();
            ctx.translate(cx + 2, py - 2 + p * 1.8);
            ctx.rotate(1.0 + p * 0.45);
            ctx.fillStyle = COAT;
            ctx.strokeStyle = OUTLINE;
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.roundRect(-4.5, -6, 9, 12, 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            drawLimb(ctx, cx + 6, py - 2, cx + 11, groundY - 1, 2.5, COAT_HI);
            drawHelmetedHead(ctx, cx + 10.5, py - 4 + p * 2, { mask: false, tilt: 1.2 + p * 0.3, r: 3.9 });
        }
    } else if (animation === "crawling") {
        // Low hands-and-knees crawl moving right in looping stride (centered cleanly inside 48x48)
        const crawl = Math.sin(theta);
        const sx = cx - 3;
        drawGroundShadow(ctx, sx, groundY, 15.5, 3.6);
        // Back leg + knee
        drawLimb(ctx, sx - 11 + crawl * 2, groundY - 1.5, sx - 4, groundY - 4.5, 3.2, COAT_SHADE);
        drawLimb(ctx, sx - 12 - crawl * 2, groundY - 1, sx - 5, groundY - 3.5, 3.2, COAT);
        ctx.fillStyle = BOOTS;
        ctx.fillRect(sx - 14 + crawl * 1.5, groundY - 2.6, 3.8, 2.5);
        // Horizontal prone torso
        ctx.fillStyle = COAT;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(sx - 7, groundY - 9.5, 13.5, 6.8, 2.4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = COAT_HI;
        ctx.fillRect(sx - 6, groundY - 8.7, 11.5, 2.8);
        ctx.fillStyle = WEBBING;
        ctx.fillRect(sx - 1.5, groundY - 9.5, 2.0, 6.8);
        // Reaching forearm
        drawLimb(ctx, sx + 5, groundY - 5.5, sx + 11.5 + crawl * 2.5, groundY - 1.5, 2.5, COAT_HI);
        drawHelmetedHead(ctx, sx + 9.2, groundY - 9.5, { mask: false, tilt: 0.75, r: 3.8 });
        drawCoughPuff(ctx, sx + 11.5, groundY - 8.5, phase, 2.0);
    } else if (animation === "carried-away") {
        // Two soldiers carrying a slumped comrade between them (zero blood, crisp 3-helmet silhouette)
        const stride = Math.sin(theta);
        drawGroundShadow(ctx, cx, groundY, 17, 4.4);
        // Left bearer (masked, steady)
        drawStandingTorso(ctx, cx - 10, groundY - 11.5 + Math.abs(stride) * 0.8, 0.08, {
            mask: true,
            leftHand: [-5.5, -2],
            rightHand: [5.5, -4],
            leftFoot: [-3.5 - stride * 2.2, 11],
            rightFoot: [3.5 + stride * 2.2, 11]
        });
        // Right bearer (masked, steady)
        drawStandingTorso(ctx, cx + 10, groundY - 11.5 + Math.abs(stride) * 0.8, -0.06, {
            mask: true,
            leftHand: [-5.5, -4],
            rightHand: [5.5, -2],
            leftFoot: [-3.5 + stride * 2.2, 11],
            rightFoot: [3.5 - stride * 2.2, 11]
        });
        // Stricken comrade slumped across their inner arms in center
        drawLimb(ctx, cx - 3, groundY - 10, cx - 2.5 + stride * 1.0, groundY - 2, 2.8, COAT_SHADE);
        drawLimb(ctx, cx + 2.5, groundY - 10, cx + 3.0 - stride * 1.0, groundY - 2, 2.8, COAT);
        ctx.fillStyle = COAT_HI;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.roundRect(cx - 5.2, groundY - 19, 10.4, 10.5, 2.4);
        ctx.fill();
        ctx.stroke();
        // Slung arms over bearers' shoulders
        drawLimb(ctx, cx - 4.5, groundY - 17, cx - 10.5, groundY - 19, 2.1, COAT);
        drawLimb(ctx, cx + 4.5, groundY - 17, cx + 10.5, groundY - 19, 2.1, COAT);
        drawHelmetedHead(ctx, cx, groundY - 21.5, { mask: false, tilt: 0.45 + stride * 0.08, r: 3.7 });
    }

    ctx.restore();
}
