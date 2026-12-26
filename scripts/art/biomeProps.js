/**
 * Deterministic Canvas2D generator for blocking and cosmetic biome props (GT04 / DS15).
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies). Renders 8 prop
 * categories x 4 variants = 32 frames @ 64x64 (`anchor: [0.5, 0.78]`) with soft
 * ground drop shadows and crisp 1px #141418 exterior silhouette contours.
 */

export const PROP_SIZE = 64;
const CONTOUR = "#141418";

function drawShadow(ctx, cx, cy, rx, ry, alpha = 0.38) {
    ctx.save();
    ctx.fillStyle = `rgba(12, 14, 18, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function outlinedCircle(ctx, x, y, r, fill, highlight = null) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (highlight) {
        ctx.fillStyle = highlight;
        ctx.beginPath();
        ctx.arc(x - r * 0.25, y - r * 0.28, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
    }
}

function outlinedPoly(ctx, pts, fill, stroke = CONTOUR, lw = 1.4) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

function drawTrunk(ctx, x, y, w, h, color = "#5B4330") {
    ctx.fillStyle = color;
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.2;
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.strokeRect(x - w / 2, y - h, w, h);
}

function drawPine(ctx, cx, by, h, w, dark, mid, snow = null) {
    drawTrunk(ctx, cx, by, Math.max(4, w * 0.22), Math.max(6, h * 0.22), "#4A3628");
    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1);
        const tw = w * (1 - t * 0.38);
        const ty = by - h * (0.20 + i * 0.24);
        const th = h * 0.42;
        outlinedPoly(ctx, [
            [cx, ty - th],
            [cx - tw / 2, ty],
            [cx + tw / 2, ty]
        ], i === 0 ? dark : mid);
        if (snow) {
            ctx.fillStyle = snow;
            ctx.beginPath();
            ctx.moveTo(cx, ty - th + 1.5);
            ctx.lineTo(cx - tw * 0.28, ty - th * 0.42);
            ctx.lineTo(cx, ty - th * 0.56);
            ctx.lineTo(cx + tw * 0.26, ty - th * 0.42);
            ctx.closePath();
            ctx.fill();
        }
    }
}

function drawPalm(ctx, cx, by, lean, h, frondColor, frondHi) {
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 6.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, by);
    ctx.quadraticCurveTo(cx + lean * 0.6, by - h * 0.55, cx + lean, by - h);
    ctx.stroke();

    ctx.strokeStyle = "#8C6F4D";
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(cx, by);
    ctx.quadraticCurveTo(cx + lean * 0.6, by - h * 0.55, cx + lean, by - h);
    ctx.stroke();

    const tx = cx + lean;
    const ty = by - h;
    const angles = [-2.6, -2.0, -1.2, -0.5, 0.2, 0.9];
    for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        const fx = tx + Math.cos(a) * 14;
        const fy = ty + Math.sin(a) * 10 + 4;
        outlinedPoly(ctx, [
            [tx, ty],
            [tx + Math.cos(a - 0.28) * 8, ty + Math.sin(a - 0.28) * 6],
            [fx, fy],
            [tx + Math.cos(a + 0.28) * 8, ty + Math.sin(a + 0.28) * 6]
        ], i % 2 === 0 ? frondColor : frondHi, CONTOUR, 1.0);
    }
}

function drawTreesTemperate(ctx, variant) {
    if (variant === 0) {
        // Oak
        drawShadow(ctx, 32, 50, 16, 7);
        drawTrunk(ctx, 32, 50, 7, 16);
        outlinedCircle(ctx, 24, 30, 11, "#3B542E", "#52703F");
        outlinedCircle(ctx, 40, 31, 10, "#354C2A", "#4C6A3A");
        outlinedCircle(ctx, 32, 23, 13, "#446234", "#5F8248");
    } else if (variant === 1) {
        // Pine cluster
        drawShadow(ctx, 32, 51, 17, 7);
        drawPine(ctx, 23, 49, 30, 18, "#29412A", "#385739");
        drawPine(ctx, 41, 51, 26, 16, "#2D472D", "#3E5F3E");
        drawPine(ctx, 32, 53, 38, 22, "#243A26", "#355336");
    } else if (variant === 2) {
        // Birch
        drawShadow(ctx, 32, 50, 14, 6);
        drawTrunk(ctx, 32, 50, 5, 21, "#C8C3B4");
        ctx.fillStyle = "#3E3B34";
        ctx.fillRect(30, 36, 3, 2);
        ctx.fillRect(31, 43, 3, 2);
        outlinedCircle(ctx, 25, 27, 9, "#6D8346", "#8BA15E");
        outlinedCircle(ctx, 39, 26, 9, "#61773F", "#7E9655");
        outlinedCircle(ctx, 32, 19, 10, "#758D4C", "#95AC66");
    } else {
        // Dense copse
        drawShadow(ctx, 32, 51, 22, 8);
        outlinedCircle(ctx, 19, 38, 9, "#334A28", "#486438");
        outlinedCircle(ctx, 45, 39, 9, "#334A28", "#486438");
        drawTrunk(ctx, 32, 50, 7, 14);
        outlinedCircle(ctx, 27, 29, 11, "#3F5B31", "#587B44");
        outlinedCircle(ctx, 38, 30, 10, "#38512C", "#506F3E");
        outlinedCircle(ctx, 32, 21, 11, "#496938", "#658A4F");
    }
}

function drawTreesDesert(ctx, variant) {
    if (variant === 0) {
        // Date palms
        drawShadow(ctx, 32, 51, 16, 6);
        drawPalm(ctx, 26, 51, -6, 30, "#4F6B36", "#668548");
        drawPalm(ctx, 39, 52, 7, 24, "#476030", "#5D7A41");
    } else if (variant === 1) {
        // Scrub acacia
        drawShadow(ctx, 32, 51, 18, 6);
        drawTrunk(ctx, 32, 50, 6, 17, "#6E553D");
        ctx.strokeStyle = "#6E553D";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(32, 39);
        ctx.lineTo(22, 32);
        ctx.moveTo(32, 37);
        ctx.lineTo(42, 31);
        ctx.stroke();
        outlinedPoly(ctx, [[12, 31], [22, 22], [42, 22], [52, 31], [44, 34], [20, 34]], "#5F6F3D");
        ctx.fillStyle = "#77884E";
        ctx.fillRect(20, 24, 24, 4);
    } else if (variant === 2) {
        // Joshua tree / yucca
        drawShadow(ctx, 32, 51, 13, 6);
        drawTrunk(ctx, 32, 51, 6, 26, "#7A6247");
        outlinedPoly(ctx, [[29, 34], [19, 30], [18, 22], [23, 22], [24, 28], [29, 30]], "#7A6247");
        outlinedPoly(ctx, [[35, 31], [45, 28], [46, 20], [41, 20], [40, 26], [35, 27]], "#7A6247");
        for (const [tx, ty] of [[20, 21], [32, 22], [44, 19]]) {
            outlinedCircle(ctx, tx, ty, 6, "#57683A", "#71844F");
        }
    } else {
        // Oasis cluster
        drawShadow(ctx, 32, 51, 20, 7);
        ctx.fillStyle = "#3E6468";
        ctx.strokeStyle = "#8C7D60";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(32, 48, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawPalm(ctx, 22, 48, -5, 27, "#4B6935", "#638448");
        drawPalm(ctx, 42, 49, 6, 22, "#456030", "#5C7C43");
    }
}

function drawTreesWinter(ctx, variant) {
    if (variant === 0) {
        // Snow-laden pine
        drawShadow(ctx, 32, 51, 15, 6);
        drawPine(ctx, 32, 51, 39, 26, "#28393E", "#384E54", "#C9D4DE");
    } else if (variant === 1) {
        // Frosted spruce pair
        drawShadow(ctx, 32, 51, 18, 7);
        drawPine(ctx, 23, 50, 32, 19, "#2B3D43", "#3B525A", "#C4CFD9");
        drawPine(ctx, 41, 51, 27, 17, "#2B3D43", "#3B525A", "#C4CFD9");
    } else if (variant === 2) {
        // Bare birch
        drawShadow(ctx, 32, 51, 12, 5);
        drawTrunk(ctx, 32, 51, 5, 28, "#BEBFC2");
        ctx.strokeStyle = "#5B6068";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(32, 34); ctx.lineTo(20, 22);
        ctx.moveTo(32, 32); ctx.lineTo(44, 21);
        ctx.moveTo(32, 24); ctx.lineTo(24, 14);
        ctx.moveTo(32, 24); ctx.lineTo(40, 14);
        ctx.stroke();
        ctx.fillStyle = "#D4DEE8";
        ctx.fillRect(20, 49, 24, 4);
    } else {
        // Snowy thicket
        drawShadow(ctx, 32, 51, 20, 7);
        outlinedCircle(ctx, 20, 40, 9, "#36464F", "#C8D4DE");
        outlinedCircle(ctx, 44, 40, 9, "#36464F", "#C8D4DE");
        outlinedCircle(ctx, 32, 35, 11, "#3E5059", "#D3DEE8");
    }
}

function drawRockSet(ctx, variant, base, hi, dark, cap = null) {
    drawShadow(ctx, 32, 49, 18 + (variant % 2) * 3, 7);
    if (variant === 0) {
        outlinedPoly(ctx, [[16, 48], [19, 32], [30, 25], [43, 30], [49, 46], [38, 50]], base);
        outlinedPoly(ctx, [[19, 32], [30, 25], [35, 36], [24, 40]], hi);
        outlinedPoly(ctx, [[35, 36], [43, 30], [49, 46], [38, 50]], dark);
    } else if (variant === 1) {
        outlinedPoly(ctx, [[12, 48], [18, 34], [28, 36], [33, 48]], base);
        outlinedPoly(ctx, [[27, 48], [32, 21], [42, 24], [51, 46], [40, 50]], base);
        outlinedPoly(ctx, [[32, 21], [42, 24], [38, 38], [29, 38]], hi);
    } else if (variant === 2) {
        outlinedPoly(ctx, [[14, 48], [20, 30], [28, 16], [39, 26], [48, 46], [34, 51]], base);
        outlinedPoly(ctx, [[20, 30], [28, 16], [33, 30], [24, 38]], hi);
        outlinedPoly(ctx, [[33, 30], [39, 26], [48, 46], [34, 51]], dark);
    } else {
        outlinedPoly(ctx, [[12, 48], [16, 36], [26, 32], [36, 35], [46, 32], [52, 46], [32, 51]], base);
        outlinedPoly(ctx, [[16, 36], [26, 32], [34, 42], [20, 44]], hi);
    }
    if (cap) {
        ctx.fillStyle = cap;
        ctx.beginPath();
        if (variant === 2) {
            ctx.moveTo(28, 17); ctx.lineTo(22, 28); ctx.lineTo(35, 29);
        } else {
            ctx.moveTo(21, 31); ctx.lineTo(30, 26); ctx.lineTo(41, 30); ctx.lineTo(35, 34);
        }
        ctx.closePath();
        ctx.fill();
    }
}

function drawRuins(ctx, variant) {
    drawShadow(ctx, 32, 50, 20, 7);
    if (variant === 0) {
        // Crumbled concrete wall
        outlinedPoly(ctx, [[14, 48], [14, 24], [25, 24], [29, 34], [36, 30], [44, 38], [48, 36], [48, 48]], "#6C6D69");
        outlinedPoly(ctx, [[16, 26], [24, 26], [24, 46], [16, 46]], "#858680");
        ctx.strokeStyle = "#3E2D22";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(26, 28); ctx.lineTo(31, 22);
        ctx.moveTo(37, 31); ctx.lineTo(42, 26);
        ctx.stroke();
    } else if (variant === 1) {
        // Scorched highway pillar
        outlinedPoly(ctx, [[24, 49], [24, 18], [40, 18], [40, 49]], "#646664");
        outlinedPoly(ctx, [[16, 20], [48, 20], [46, 28], [18, 28]], "#777974");
        outlinedPoly(ctx, [[20, 42], [29, 38], [32, 48]], "#4A4C4B");
        outlinedCircle(ctx, 32, 32, 6, "#2A2B2E");
    } else if (variant === 2) {
        // Rusted vehicle hulk
        outlinedPoly(ctx, [[14, 44], [18, 32], [44, 32], [50, 42], [48, 48], [14, 48]], "#6A4B38");
        outlinedPoly(ctx, [[22, 32], [27, 23], [39, 23], [43, 32]], "#583D2D");
        outlinedCircle(ctx, 22, 47, 5, "#252628");
        outlinedCircle(ctx, 42, 47, 5, "#252628");
    } else {
        // Cratered foundation
        outlinedPoly(ctx, [[12, 44], [20, 34], [44, 34], [52, 44], [44, 52], [20, 52]], "#62635E");
        outlinedCircle(ctx, 32, 43, 10, "#2E2F2C", "#42433F");
        outlinedPoly(ctx, [[16, 36], [20, 26], [28, 32]], "#7B7C77");
    }
}

function drawCivStructures(ctx, variant) {
    drawShadow(ctx, 32, 50, 21, 8);
    if (variant === 0) {
        // Pitched-roof cottage
        outlinedPoly(ctx, [[14, 30], [50, 30], [50, 50], [14, 50]], "#B5A996");
        outlinedPoly(ctx, [[11, 32], [32, 14], [53, 32]], "#7E4B3B");
        ctx.fillStyle = "#47352A";
        ctx.fillRect(28, 38, 8, 12);
        ctx.fillStyle = "#5D7A8A";
        ctx.fillRect(19, 36, 6, 6);
        ctx.fillRect(39, 36, 6, 6);
    } else if (variant === 1) {
        // Brick townhouse
        outlinedPoly(ctx, [[16, 18], [48, 18], [48, 50], [16, 50]], "#8D594A");
        outlinedPoly(ctx, [[14, 18], [48, 18], [50, 23], [16, 23]], "#4C4E52");
        ctx.fillStyle = "#628296";
        for (const wy of [26, 36]) {
            for (const wx of [21, 30, 39]) ctx.fillRect(wx, wy, 5, 6);
        }
        ctx.fillStyle = "#3B2E26";
        ctx.fillRect(30, 44, 6, 6);
    } else if (variant === 2) {
        // Water tower
        ctx.strokeStyle = "#3F4348";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(22, 50); ctx.lineTo(26, 28);
        ctx.moveTo(42, 50); ctx.lineTo(38, 28);
        ctx.moveTo(24, 42); ctx.lineTo(40, 34);
        ctx.moveTo(40, 42); ctx.lineTo(24, 34);
        ctx.stroke();
        outlinedPoly(ctx, [[20, 14], [44, 14], [44, 30], [20, 30]], "#8A929A");
        outlinedPoly(ctx, [[18, 15], [32, 6], [46, 15]], "#586068");
    } else {
        // Grain barn
        outlinedPoly(ctx, [[12, 32], [52, 32], [52, 50], [12, 50]], "#8A443A");
        outlinedPoly(ctx, [[10, 32], [18, 20], [32, 13], [46, 20], [54, 32]], "#544A45");
        ctx.fillStyle = "#D4CFC4";
        ctx.strokeStyle = "#3E2622";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(24, 36, 16, 14);
        ctx.beginPath();
        ctx.moveTo(24, 36); ctx.lineTo(40, 50);
        ctx.moveTo(40, 36); ctx.lineTo(24, 50);
        ctx.stroke();
    }
}

export function drawBiomeProp(ctx, info) {
    const { animation, frame = 0, width = PROP_SIZE, height = PROP_SIZE } = info;
    ctx.clearRect(0, 0, width, height);
    const v = ((frame % 4) + 4) % 4;
    switch (animation) {
    case "trees-temperate":
        drawTreesTemperate(ctx, v);
        break;
    case "trees-desert":
        drawTreesDesert(ctx, v);
        break;
    case "trees-winter":
        drawTreesWinter(ctx, v);
        break;
    case "rocks-temperate":
        drawRockSet(ctx, v, "#696B64", "#82857C", "#484A45", "#51643D");
        break;
    case "rocks-desert":
        drawRockSet(ctx, v, "#8C6848", "#AB8562", "#614631", "#9C7754");
        break;
    case "rocks-winter":
        drawRockSet(ctx, v, "#5E6770", "#7D8892", "#3E454D", "#C8D4DE");
        break;
    case "ruins":
        drawRuins(ctx, v);
        break;
    case "civ-structures":
        drawCivStructures(ctx, v);
        break;
    default:
        throw new Error(`Unknown biome prop animation: ${animation}`);
    }
}
