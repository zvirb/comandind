/**
 * Deterministic Canvas2D generator for the 1950s twin-prop cargo supply plane
 * (with matching ground shadow) and parachuting fuel crate (GV07 / SupplyOverlay).
 *
 * - `supply-plane`: 8 frames @ 144x112 (`anchor: [0.5, 0.5]`, `team: false`)
 *     fly-right (2), fly-left (2), shadow-right (2), shadow-left (2)
 * - `fuel-crate`: 8 frames @ 48x64 (`anchor: [0.5, 0.78]`, `team: false`)
 *     falling (4 loop), landed (2), low (2)
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const PLANE_W = 144;
export const PLANE_H = 112;
export const CRATE_W = 48;
export const CRATE_H = 64;

const CONTOUR = "#151815";

function tracePlaneOutline(ctx) {
    // Canonical right-facing (+X) top-down 1950s twin-prop transport silhouette
    // Fuselage nose -> starboard wing -> tailplane -> rudder -> port wing
    ctx.beginPath();
    ctx.moveTo(58, 0);
    ctx.quadraticCurveTo(56, -7, 42, -9);
    ctx.lineTo(18, -9);
    // Upper (port) wing
    ctx.lineTo(2, -48);
    ctx.lineTo(-14, -48);
    ctx.lineTo(-12, -9);
    // Rear fuselage taper
    ctx.lineTo(-42, -6);
    // Upper horizontal stabilizer
    ctx.lineTo(-54, -20);
    ctx.lineTo(-62, -20);
    ctx.lineTo(-56, -4);
    ctx.lineTo(-59, 0);
    ctx.lineTo(-56, 4);
    // Lower horizontal stabilizer
    ctx.lineTo(-62, 20);
    ctx.lineTo(-54, 20);
    ctx.lineTo(-42, 6);
    ctx.lineTo(-12, 9);
    // Lower (starboard) wing
    ctx.lineTo(-14, 48);
    ctx.lineTo(2, 48);
    ctx.lineTo(18, 9);
    ctx.lineTo(42, 9);
    ctx.quadraticCurveTo(56, 7, 58, 0);
    ctx.closePath();
}

function drawSupplyPlane(ctx, { animation, frame = 0 }) {
    const dir = animation.endsWith("left") ? -1 : 1;
    const isShadow = animation.startsWith("shadow");
    const f = frame & 1;

    ctx.save();
    ctx.translate(PLANE_W * 0.5, PLANE_H * 0.5);
    ctx.scale(dir, 1);

    if (isShadow) {
        ctx.fillStyle = "rgba(10, 12, 14, 0.34)";
        tracePlaneOutline(ctx);
        ctx.fill();
        // Subtle twin engine nacelle & spinning prop disc shadow modulation
        const pr = f === 0 ? 11 : 9.5;
        for (const ey of [-22, 22]) {
            ctx.beginPath();
            ctx.ellipse(22, ey, 2.6, pr, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        return;
    }

    // Olive-drab base fuselage & wings
    tracePlaneOutline(ctx);
    ctx.fillStyle = "#5E6B52";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.8;
    ctx.fill();
    ctx.stroke();

    // Sunlit wing leading edges & panel lines
    ctx.fillStyle = "#768466";
    ctx.beginPath();
    ctx.moveTo(16, -9); ctx.lineTo(2, -47); ctx.lineTo(-4, -47); ctx.lineTo(4, -9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, 9); ctx.lineTo(2, 47); ctx.lineTo(-4, 47); ctx.lineTo(4, 9);
    ctx.closePath();
    ctx.fill();

    // Subtle fuselage center spine highlight & invasion stripes
    ctx.fillStyle = "#859373";
    ctx.beginPath();
    ctx.ellipse(4, 0, 38, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#D8D4C2";
    ctx.fillRect(-30, -7, 4, 14);
    ctx.fillRect(-22, -7.5, 4, 15);
    ctx.fillStyle = "#2A2E28";
    ctx.fillRect(-26, -7.2, 4, 14.4);

    // Wing white star roundels (neutral supply insignia)
    ctx.fillStyle = "#E8E6DC";
    ctx.strokeStyle = "#3A4234";
    ctx.lineWidth = 0.8;
    for (const wy of [-34, 34]) {
        ctx.beginPath();
        ctx.arc(-5, wy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    // Cockpit glazing nose canopy
    ctx.fillStyle = "#2C4252";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(39, -5.5);
    ctx.quadraticCurveTo(48, 0, 39, 5.5);
    ctx.lineTo(35, 4.5);
    ctx.lineTo(35, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#88B4CC";
    ctx.fillRect(38, -3, 3.2, 2.2);

    // Twin engine nacelles + spinning radial propellers
    for (const ey of [-22, 22]) {
        ctx.fillStyle = "#485240";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(0, ey - 4.5, 22, 9, 3);
        ctx.fill();
        ctx.stroke();
        // Cowling ring
        ctx.fillStyle = "#2E332B";
        ctx.fillRect(19, ey - 4, 3.5, 8);
        // Spinning prop blur + alternating blade angle
        ctx.fillStyle = "rgba(226, 232, 240, 0.42)";
        ctx.beginPath();
        ctx.ellipse(23.5, ey, 2.2, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#1E201D";
        ctx.lineWidth = 1.6;
        const bSpan = f === 0 ? 10.5 : 7.0;
        ctx.beginPath();
        ctx.moveTo(23.5, ey - bSpan);
        ctx.lineTo(23.5, ey + bSpan);
        ctx.stroke();
    }

    // Subtle red/green navigation tip lights
    ctx.fillStyle = f === 0 ? "#EF4444" : "#991B1B";
    ctx.beginPath();
    ctx.arc(-5, -47, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = f === 0 ? "#22C55E" : "#15803D";
    ctx.beginPath();
    ctx.arc(-5, 47, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Nose anti-collision strobe pulse
    ctx.fillStyle = f === 0 ? "#FFE9B0" : "#B88420";
    ctx.beginPath();
    ctx.arc(54, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawCrateBody(ctx, cx, cy, isLow) {
    // Contact ground shadow
    ctx.fillStyle = "rgba(12, 14, 16, 0.36)";
    ctx.beginPath();
    ctx.ellipse(cx + 1, cy + 9, 14, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden palletized military supply crate
    ctx.fillStyle = isLow ? "#5D523A" : "#7A6740";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.3;
    ctx.fillRect(cx - 11, cy - 8, 22, 16);
    ctx.strokeRect(cx - 11, cy - 8, 22, 16);

    // Steel reinforcing corner straps
    ctx.fillStyle = "#3E4348";
    ctx.fillRect(cx - 11, cy - 8, 22, 2.2);
    ctx.fillRect(cx - 11, cy + 5.8, 22, 2.2);
    ctx.fillRect(cx - 4.5, cy - 8, 2, 16);
    ctx.fillRect(cx + 2.5, cy - 8, 2, 16);

    if (isLow) {
        // Nearly empty open crate cavity showing 1 remnant fuel drum
        ctx.fillStyle = "#2A251A";
        ctx.fillRect(cx - 9, cy - 6, 18, 8);
        ctx.fillStyle = "#D97706";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 0.8;
        ctx.fillRect(cx - 7, cy - 5, 5, 6);
        ctx.strokeRect(cx - 7, cy - 5, 5, 6);
    } else {
        // Amber fuel hazard diamond stencil
        ctx.fillStyle = "#F59E0B";
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3.6);
        ctx.lineTo(cx + 3.6, cy);
        ctx.lineTo(cx, cy + 3.6);
        ctx.lineTo(cx - 3.6, cy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 0.7;
        ctx.stroke();
    }
}

function drawFuelCrate(ctx, { animation, frame = 0 }) {
    if (animation === "falling") {
        const f = Math.max(0, Math.min(3, frame | 0));
        const sway = Math.sin((f / 4) * Math.PI * 2) * 0.14;
        ctx.save();
        ctx.translate(24, 14);
        ctx.rotate(sway);

        // Suspension rigging lines connecting silk canopy to crate corners
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 0.9;
        for (const ox of [-15, -7, 7, 15]) {
            ctx.beginPath();
            ctx.moveTo(ox, 10);
            ctx.lineTo(ox * 0.55, 31);
            ctx.stroke();
        }

        // Ribbed 1950s silk cargo parachute canopy
        ctx.fillStyle = "#E5DFCF";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-17, 10);
        ctx.quadraticCurveTo(-15, -10, 0, -10);
        ctx.quadraticCurveTo(15, -10, 17, 10);
        ctx.quadraticCurveTo(8, 7, 0, 10);
        ctx.quadraticCurveTo(-8, 7, -17, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Olive-drab & orange parachute panel stripes
        ctx.fillStyle = "#C96A2B";
        ctx.beginPath();
        ctx.moveTo(-6, 9);
        ctx.quadraticCurveTo(-5, -9, 0, -10);
        ctx.quadraticCurveTo(5, -9, 6, 9);
        ctx.closePath();
        ctx.fill();

        // Hanging supply crate
        drawCrateBody(ctx, 0, 38, false);
        ctx.restore();
        return;
    }

    if (animation === "landed") {
        const f = frame & 1;
        // Folded discarded chute draped behind crate
        ctx.fillStyle = f === 0 ? "#DDD6C4" : "#CFC7B2";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(15 + f * 3, 47, 10, 5.2, -0.3 + f * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        drawCrateBody(ctx, 25, 48, false);

        // Two strapped steel fuel drums beside the landed crate
        for (let i = 0; i < 2; i++) {
            const dx = 36 + (i === 1 ? -2 : 0);
            const dy = 41 + i * 6 + f * 0.5;
            ctx.fillStyle = i === 0 ? "#D97706" : "#B45309";
            ctx.strokeStyle = CONTOUR;
            ctx.lineWidth = 0.9;
            ctx.fillRect(dx - 3.5, dy - 4.5, 7, 9);
            ctx.strokeRect(dx - 3.5, dy - 4.5, 7, 9);
            ctx.fillStyle = "#F59E0B";
            ctx.beginPath();
            ctx.ellipse(dx, dy - 4.5, 3.5, 1.4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
        return;
    }

    // `low` (nearly empty crate with tilted lid)
    const f = frame & 1;
    drawCrateBody(ctx, 24, 48, true);
    ctx.save();
    ctx.translate(24, 40);
    ctx.rotate(-0.42 - f * 0.14);
    ctx.fillStyle = "#6B5A38";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.fillRect(-11, -3, 22, 3.5);
    ctx.strokeRect(-11, -3, 22, 3.5);
    ctx.restore();
}

export function drawSupplyPlaneFrame(ctx, info) {
    if ((info.layer || "base") !== "base") return;
    drawSupplyPlane(ctx, info);
}

export function drawFuelCrateFrame(ctx, info) {
    if ((info.layer || "base") !== "base") return;
    drawFuelCrate(ctx, info);
}
