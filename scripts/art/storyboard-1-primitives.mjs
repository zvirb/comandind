/**
 * Shared 1950s Cold-War lithograph / newsreel SVG primitives and motifs for Storyboard I.
 * Palette strictly follows DS01-DS04 approved tokens + GT09 cyan-blue Cherenkovite.
 * NO green-crystal hexes anywhere. NO forbidden legacy faction names.
 */

export const C = Object.freeze({
    void: "#0B0D10",
    ink: "#141619",
    // Cherenkovite / Blueglass (cyan-blue exclusively)
    cWhite: "#E0F7FF",
    cEdge: "#C4E8FF",
    cBright: "#67E8F9",
    cCore: "#4CB8FF",
    cOzone: "#38BDF8",
    cDeep: "#0EA5E9",
    cMid: "#1B5291",
    cAbyss: "#0C4A6E",
    // UNCC (Faction A)
    unDark: "#1F2420",
    unMid: "#2C332D",
    unPlate: "#3F483E",
    unLight: "#5B6558",
    unBorder: "#525C50",
    brass: "#C59B38",
    amber: "#E89D24",
    amberLit: "#F5B447",
    unBlue: "#5DA6F0",
    unSteel: "#2E86DE",
    cream: "#F2EFE6",
    // NALF (Faction B)
    nalfDark: "#12161B",
    nalfMid: "#1A1F26",
    nalfPlate: "#262E38",
    nalfChrome: "#A9B8C8",
    vermilion: "#D94B3D",
    vermilionLit: "#E8685B",
    silver: "#EFF3F8",
    // GEC (Faction C)
    gecDark: "#13181E",
    gecMid: "#1B2229",
    gecPlate: "#27313B",
    gecIvory: "#EAE5D8",
    gecIvoryShade: "#C5BFAF",
    copper: "#C87643",
    // Biomes & materials
    desertSkyHi: "#6A5643",
    desertSkyLo: "#C8A473",
    desertSand: "#9A8562",
    desertClay: "#7C664A",
    desertDark: "#4B3D2C",
    concrete: "#8A929A",
    concreteShade: "#5E666E",
    concreteDark: "#383F46",
    snow: "#B4BEC6",
    snowMid: "#86919B",
    snowShade: "#5A646E",
    newsprint: "#DDD4BE",
    newsprintShade: "#C4B9A0",
    newsprintInk: "#1D1B17",
    sepia: "#B79B6B",
    sepiaDark: "#6A5437",
    wood: "#5C402C",
    woodDark: "#3B271A",
    mahogany: "#4C2B20",
    mahoganyDark: "#2D1812",
    lead: "#4B5056",
    rust: "#8C4A32",
    teaAmber: "#D98A2B",
    teaLit: "#F5C26B"
});

export function esc(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/** Shared <defs> block included on every 1280x720 SVG plate. */
export function sharedDefs(panelId) {
    return `<defs>
  <linearGradient id="sky-night" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#070B12"/><stop offset="55%" stop-color="#101A28"/><stop offset="100%" stop-color="#182C40"/>
  </linearGradient>
  <linearGradient id="sky-newsreel" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#121417"/><stop offset="60%" stop-color="#282C30"/><stop offset="100%" stop-color="#484E54"/>
  </linearGradient>
  <linearGradient id="sky-dusk" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#2B2428"/><stop offset="46%" stop-color="#7B4B3A"/><stop offset="82%" stop-color="#C9874A"/><stop offset="100%" stop-color="#E5B974"/>
  </linearGradient>
  <linearGradient id="sky-dawn" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#1D2A3A"/><stop offset="52%" stop-color="#4D667B"/><stop offset="84%" stop-color="#C09A72"/><stop offset="100%" stop-color="#E4C89B"/>
  </linearGradient>
  <linearGradient id="sky-rain" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#2A3138"/><stop offset="58%" stop-color="#4C555E"/><stop offset="100%" stop-color="#707A82"/>
  </linearGradient>
  <linearGradient id="sky-alpine" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#08101C"/><stop offset="58%" stop-color="#13253B"/><stop offset="100%" stop-color="#223F5C"/>
  </linearGradient>
  <linearGradient id="sky-salt" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#36628A"/><stop offset="62%" stop-color="#7BA4C4"/><stop offset="100%" stop-color="#CEDCE6"/>
  </linearGradient>
  <linearGradient id="sky-orbit" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#030508"/><stop offset="45%" stop-color="#091524"/><stop offset="100%" stop-color="#17446E"/>
  </linearGradient>
  <linearGradient id="sky-lab" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#232B33"/><stop offset="100%" stop-color="#14191F"/>
  </linearGradient>
  <linearGradient id="sand-grad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#A89069"/><stop offset="55%" stop-color="#8A7252"/><stop offset="100%" stop-color="#584632"/>
  </linearGradient>
  <linearGradient id="concrete-grad" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#9CA4AC"/><stop offset="55%" stop-color="#707880"/><stop offset="100%" stop-color="#484F56"/>
  </linearGradient>
  <linearGradient id="crystal-grad" x1="0" y1="0" x2="0.4" y2="1">
    <stop offset="0%" stop-color="#E0F7FF"/><stop offset="35%" stop-color="#67E8F9"/><stop offset="72%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#0C4A6E"/>
  </linearGradient>
  <linearGradient id="crystal-facet-l" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#C4E8FF"/><stop offset="100%" stop-color="#38BDF8"/>
  </linearGradient>
  <linearGradient id="crystal-facet-r" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#4CB8FF"/><stop offset="100%" stop-color="#0C4A6E"/>
  </linearGradient>
  <radialGradient id="glow-cyan" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#E0F7FF" stop-opacity="0.92"/>
    <stop offset="28%" stop-color="#67E8F9" stop-opacity="0.58"/>
    <stop offset="62%" stop-color="#38BDF8" stop-opacity="0.22"/>
    <stop offset="100%" stop-color="#0EA5E9" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="glow-amber" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#FFE4A3" stop-opacity="0.9"/>
    <stop offset="40%" stop-color="#E89D24" stop-opacity="0.42"/>
    <stop offset="100%" stop-color="#E89D24" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="glow-fire" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#FFF7DC" stop-opacity="0.98"/>
    <stop offset="32%" stop-color="#FFB347" stop-opacity="0.72"/>
    <stop offset="70%" stop-color="#D94B3D" stop-opacity="0.28"/>
    <stop offset="100%" stop-color="#8F2720" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="vignette" cx="50%" cy="50%" r="72%">
    <stop offset="60%" stop-color="#0B0D10" stop-opacity="0"/>
    <stop offset="100%" stop-color="#0B0D10" stop-opacity="0.62"/>
  </radialGradient>
  <pattern id="halftone" width="8" height="8" patternUnits="userSpaceOnUse">
    <circle cx="2" cy="2" r="0.9" fill="#0B0D10" fill-opacity="0.16"/>
    <circle cx="6" cy="6" r="0.7" fill="#0B0D10" fill-opacity="0.1"/>
  </pattern>
  <pattern id="rain-lines" width="28" height="44" patternUnits="userSpaceOnUse">
    <line x1="22" y1="0" x2="10" y2="44" stroke="#C4E8FF" stroke-opacity="0.24" stroke-width="1"/>
    <line x1="8" y1="6" x2="0" y2="38" stroke="#DCE6EE" stroke-opacity="0.16" stroke-width="0.8"/>
  </pattern>
  <pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
    <line x1="0" y1="0" x2="0" y2="10" stroke="#0B0D10" stroke-opacity="0.14" stroke-width="1.2"/>
  </pattern>
  <pattern id="map-stipple" width="12" height="12" patternUnits="userSpaceOnUse">
    <circle cx="3" cy="3" r="1.4" fill="#4CB8FF" fill-opacity="0.55"/>
    <circle cx="9" cy="8" r="1.1" fill="#67E8F9" fill-opacity="0.4"/>
  </pattern>
  <clipPath id="clip-${panelId.replace(/\./g, "-")}">
    <rect x="0" y="0" width="1280" height="720"/>
  </clipPath>
</defs>`;
}

/** Wrap a finished scene inside a valid 16:9 SVG plate with metadata plate and vignette. */
export function wrapPanel(panel, body, { showStamp = true } = {}) {
    const motifAttr = panel.motifs.length ? ` data-motifs="${panel.motifs.join(",")}"` : "";
    const stamp = showStamp ? `
  <g transform="translate(22,664)" opacity="0.95">
    <rect x="0" y="0" width="${Math.min(540, 145 + panel.title.length * 8.6 + panel.date.length * 6.5)}" height="36" rx="2" fill="#0B0D10" fill-opacity="0.86" stroke="${panel.factions.includes("factionC") && !panel.factions.includes("factionA") ? C.copper : panel.factions.includes("factionB") && !panel.factions.includes("factionA") ? C.vermilion : C.brass}" stroke-width="1.2"/>
    <rect x="0" y="0" width="52" height="36" fill="${panel.factions.includes("factionC") && !panel.factions.includes("factionA") ? C.gecPlate : panel.factions.includes("factionB") && !panel.factions.includes("factionA") ? C.nalfPlate : C.unMid}"/>
    <text x="26" y="24" text-anchor="middle" font-family="'Barlow Condensed', 'Bahnschrift', sans-serif" font-weight="700" font-size="18" fill="${C.cBright}">${esc(panel.id)}</text>
    <text x="64" y="16" font-family="'Barlow Condensed', 'Bahnschrift', sans-serif" font-weight="700" font-size="14" letter-spacing="0.9" fill="${C.cream}">${esc(panel.title.toUpperCase())}</text>
    <text x="64" y="30" font-family="'IBM Plex Mono', monospace" font-size="10.5" fill="#B7B8AA">${esc(panel.date)}</text>
  </g>` : "";

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720" role="img" aria-label="Panel ${esc(panel.id)}: ${esc(panel.title)}" data-panel="${esc(panel.id)}" data-act="${esc(panel.act)}"${motifAttr}>
${sharedDefs(panel.id)}
<g clip-path="url(#clip-${panel.id.replace(/\./g, "-")})">
${body}
  <rect x="0" y="0" width="1280" height="720" fill="url(#halftone)" pointer-events="none"/>
  <rect x="0" y="0" width="1280" height="720" fill="url(#vignette)" pointer-events="none"/>
  <rect x="8" y="8" width="1264" height="704" fill="none" stroke="${C.ink}" stroke-width="4" opacity="0.65"/>
  <rect x="12" y="12" width="1256" height="696" fill="none" stroke="${C.cream}" stroke-opacity="0.14" stroke-width="1"/>
${stamp}
</g>
</svg>\n`;
}

// ============================================================
// Recurring canonical motifs (explicitly tagged with data-motif)
// ============================================================

/** Empty chair motif — 1.3, 1.4, 2.4, 3.4, 4.6, 4.8. */
export function drawEmptyChair(x, y, s = 1, { style = "wood", flip = false, label = "", highlight = true, tagMotif = true } = {}) {
    const body = style === "modern" ? "#3A4652" : style === "folding" ? "#5A625B" : "#6D4B32";
    const edge = style === "modern" ? "#9BA8B4" : "#9B7452";
    const sx = flip ? -s : s;
    return `<g${tagMotif ? ` data-motif="empty-chair"` : ""} transform="translate(${x},${y}) scale(${sx},${s})">
    ${highlight ? `<ellipse cx="0" cy="48" rx="34" ry="8" fill="#0B0D10" opacity="0.5"/>
    <ellipse cx="0" cy="-10" rx="44" ry="52" fill="url(#glow-amber)" opacity="0.22"/>` : ""}
    <rect x="-19" y="-58" width="38" height="36" rx="3" fill="${body}" stroke="${edge}" stroke-width="2"/>
    <rect x="-15" y="-50" width="30" height="5" fill="${C.ink}" opacity="0.35"/>
    <rect x="-15" y="-38" width="30" height="5" fill="${C.ink}" opacity="0.35"/>
    <rect x="-21" y="-22" width="42" height="10" rx="2" fill="${body}" stroke="${edge}" stroke-width="1.5"/>
    <polygon points="-24,6 24,6 19,-12 -19,-12" fill="${edge}" stroke="${C.ink}" stroke-width="1.5"/>
    <line x1="-20" y1="6" x2="-22" y2="48" stroke="${body}" stroke-width="5"/>
    <line x1="20" y1="6" x2="22" y2="48" stroke="${body}" stroke-width="5"/>
    <line x1="-13" y1="-12" x2="-14" y2="34" stroke="${C.ink}" stroke-width="3.5"/>
    <line x1="13" y1="-12" x2="14" y2="34" stroke="${C.ink}" stroke-width="3.5"/>
    ${label ? `<rect x="-22" y="-76" width="44" height="13" fill="${C.cream}" stroke="${C.ink}" stroke-width="1"/>
    <text x="0" y="-66" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="8" font-weight="600" fill="${C.ink}">${esc(label)}</text>` : ""}
  </g>`;
}

/** White laboratory coat motif — 1.2, 5.4, 5.5 (and assistant wear). */
export function drawWhiteCoat(x, y, s = 1, { draped = false, burnedSleeve = false } = {}) {
    if (draped) {
        return `<g data-motif="white-coat" transform="translate(${x},${y}) scale(${s})">
    <path d="M-24,-18 C-14,-28 14,-28 24,-18 L34,42 L12,48 L4,12 L-4,12 L-12,48 L-34,42 Z" fill="${C.cream}" stroke="#9BA4AD" stroke-width="1.6"/>
    <path d="M-10,-22 L0,4 L10,-22" fill="none" stroke="#8C96A0" stroke-width="1.8"/>
    <path d="M-26,-10 C-36,4 -34,26 -26,38" fill="none" stroke="${C.cream}" stroke-width="11" stroke-linecap="round"/>
    <path d="M26,-10 C36,4 34,26 26,38" fill="none" stroke="${C.cream}" stroke-width="11" stroke-linecap="round"/>
    ${burnedSleeve ? `<ellipse cx="29" cy="31" rx="7" ry="5" fill="#2A1E18" opacity="0.85"/>` : ""}
    <circle cx="0" cy="8" r="1.8" fill="#6A727A"/>
    <circle cx="0" cy="20" r="1.8" fill="#6A727A"/>
  </g>`;
    }
    return `<g data-motif="white-coat" transform="translate(${x},${y}) scale(${s})">
    <path d="M-28,-38 L-12,-46 L0,-24 L12,-46 L28,-38 L42,4 L28,12 L22,-10 L26,64 L-26,64 L-22,-10 L-28,12 L-42,4 Z" fill="${C.cream}" stroke="#8B949D" stroke-width="1.8"/>
    <path d="M-12,-46 L-3,-8 L0,-24 L3,-8 L12,-46" fill="#DCE2E8" stroke="#8B949D" stroke-width="1.2"/>
    <line x1="0" y1="-8" x2="0" y2="62" stroke="#9AA3AC" stroke-width="1.2"/>
    <rect x="-20" y="16" width="12" height="14" fill="none" stroke="#9AA3AC" stroke-width="1.2"/>
    <rect x="8" y="16" width="12" height="14" fill="none" stroke="#9AA3AC" stroke-width="1.2"/>
    ${burnedSleeve ? `<path d="M28,0 Q36,6 32,12 Q24,9 26,2 Z" fill="#261B15" opacity="0.9"/>` : ""}
  </g>`;
}

/** Marsa Zarqa fluted tea glass motif — 2.1, 2.4, 4.5c, 4.8. */
export function drawTeaGlass(x, y, s = 1, { inverted = false, pens = false, shaking = false } = {}) {
    return `<g data-motif="tea-glass" transform="translate(${x},${y}) scale(${s})${inverted ? " rotate(180)" : ""}">
    ${shaking ? `<path d="M-20,-18 Q-25,-6 -20,6 M20,-18 Q25,-6 20,6" fill="none" stroke="${C.cream}" stroke-width="1.6" opacity="0.72"/>` : ""}
    <ellipse cx="0" cy="18" rx="16" ry="4" fill="${C.brass}" opacity="0.9"/>
    <polygon points="-10,-16 10,-16 12,15 -12,15" fill="#DCECF5" fill-opacity="0.34" stroke="${C.cream}" stroke-width="1.5"/>
    ${!inverted ? `<polygon points="-9,-4 9,-4 10.8,14 -10.8,14" fill="${C.teaAmber}" fill-opacity="0.88"/>
    <ellipse cx="0" cy="-4" rx="9" ry="2.2" fill="${C.teaLit}"/>` : ""}
    <line x1="-4" y1="-15" x2="-5" y2="14" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1.5"/>
    <line x1="4" y1="-15" x2="5" y2="14" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="1"/>
    ${pens ? `<line x1="-4" y1="-12" x2="-12" y2="-38" stroke="#1E242B" stroke-width="3.5"/>
    <line x1="3" y1="-12" x2="10" y2="-40" stroke="${C.brass}" stroke-width="3"/>
    <line x1="0" y1="-12" x2="-1" y2="-42" stroke="#D94B3D" stroke-width="2.5"/>` : ""}
  </g>`;
}

/** Brass pocket compass motif — 1.1, 3.1, 3.3, 4.2, 4.8, 5.2. */
export function drawCompass(x, y, r = 42, angleDeg = 28, { spinning = false } = {}) {
    const ticks = Array.from({ length: 12 }, (_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        const r0 = r * 0.72;
        const r1 = r * (i % 3 === 0 ? 0.88 : 0.82);
        return `<line x1="${(Math.sin(a) * r0).toFixed(1)}" y1="${(-Math.cos(a) * r0).toFixed(1)}" x2="${(Math.sin(a) * r1).toFixed(1)}" y2="${(-Math.cos(a) * r1).toFixed(1)}" stroke="${C.ink}" stroke-width="${i % 3 === 0 ? 2 : 1}"/>`;
    }).join("");
    return `<g data-motif="compass" transform="translate(${x},${y})">
    <circle cx="0" cy="${-r - 8}" r="7" fill="none" stroke="${C.brass}" stroke-width="3"/>
    <circle r="${r + 5}" fill="${C.brass}" stroke="#6E5218" stroke-width="2.5"/>
    <circle r="${r - 2}" fill="${C.cream}" stroke="${C.ink}" stroke-width="1.5"/>
    ${ticks}
    <text x="0" y="${-r * 0.48}" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="${Math.max(8, r * 0.24)}" fill="${C.ink}">N</text>
    ${spinning ? `<g opacity="0.34" transform="rotate(${angleDeg - 42})"><polygon points="0,${-r * 0.68} 5,0 0,${r * 0.68} -5,0" fill="${C.cCore}"/></g>
    <g opacity="0.52" transform="rotate(${angleDeg + 34})"><polygon points="0,${-r * 0.68} 5,0 0,${r * 0.68} -5,0" fill="${C.cCore}"/></g>` : ""}
    <g transform="rotate(${angleDeg})">
      <polygon points="0,${-r * 0.72} ${r * 0.12},0 0,6 ${-r * 0.12},0" fill="${C.vermilion}"/>
      <polygon points="0,${r * 0.72} ${r * 0.12},0 0,-6 ${-r * 0.12},0" fill="${C.cMid}"/>
    </g>
    <circle r="${Math.max(3, r * 0.08)}" fill="${C.brass}" stroke="${C.ink}" stroke-width="1"/>
  </g>`;
}

/** Faceted cyan-blue Cherenkovite / Blueglass cluster (ZERO green!). */
export function drawCrystalCluster(x, y, s = 1, { shards = 5, glow = true } = {}) {
    const shapes = [
        { dx: 0, h: 112, w: 28, tilt: -2 },
        { dx: -24, h: 74, w: 20, tilt: -18 },
        { dx: 24, h: 82, w: 21, tilt: 16 },
        { dx: -42, h: 48, w: 15, tilt: -34 },
        { dx: 40, h: 52, w: 16, tilt: 32 },
        { dx: -10, h: 58, w: 14, tilt: -9 },
        { dx: 12, h: 64, w: 15, tilt: 9 }
    ].slice(0, shards);
    const body = shapes.map(({ dx, h, w, tilt }) => `<g transform="translate(${dx},0) rotate(${tilt})">
      <polygon points="0,${-h} ${-w * 0.5},${-h * 0.32} ${-w * 0.42},0 ${w * 0.42},0 ${w * 0.5},${-h * 0.32}" fill="url(#crystal-grad)" stroke="${C.cAbyss}" stroke-width="1.2"/>
      <polygon points="0,${-h} ${-w * 0.5},${-h * 0.32} 0,${-h * 0.12}" fill="url(#crystal-facet-l)" opacity="0.92"/>
      <polygon points="0,${-h} ${w * 0.5},${-h * 0.32} 0,${-h * 0.12}" fill="url(#crystal-facet-r)" opacity="0.88"/>
      <line x1="0" y1="${-h}" x2="0" y2="0" stroke="${C.cWhite}" stroke-opacity="0.72" stroke-width="1.1"/>
    </g>`).join("");
    return `<g transform="translate(${x},${y}) scale(${s})">
    ${glow ? `<ellipse cx="0" cy="${-34}" rx="74" ry="52" fill="url(#glow-cyan)" opacity="0.78"/>` : ""}
    ${body}
  </g>`;
}

/** Heavy UNCC tank silhouette (riveted olive-steel). */
export function drawTankUN(x, y, s = 1, { flip = false } = {}) {
    return `<g transform="translate(${x},${y}) scale(${flip ? -s : s},${s})">
    <ellipse cx="0" cy="24" rx="58" ry="8" fill="#0B0D10" opacity="0.48"/>
    <rect x="-52" y="2" width="104" height="20" rx="8" fill="#202521" stroke="${C.ink}" stroke-width="2"/>
    ${[-38, -22, -6, 10, 26, 40].map((cx) => `<circle cx="${cx}" cy="13" r="6" fill="#464E46" stroke="${C.ink}" stroke-width="1.2"/>`).join("")}
    <polygon points="-48,2 -40,-14 42,-14 52,2" fill="${C.unPlate}" stroke="${C.ink}" stroke-width="1.8"/>
    <polygon points="-24,-14 -16,-32 22,-32 28,-14" fill="${C.unLight}" stroke="${C.ink}" stroke-width="1.8"/>
    <rect x="24" y="-27" width="48" height="7" fill="${C.unPlate}" stroke="${C.ink}" stroke-width="1.5"/>
    <rect x="68" y="-29" width="7" height="11" fill="${C.ink}"/>
    <rect x="-6" y="-28" width="18" height="6" fill="${C.unBlue}"/>
    <circle cx="-16" cy="-35" r="3" fill="${C.brass}"/>
  </g>`;
}

/** Slim ivory GEC oscillating-turret tank with optional wet pale-blue UN band. */
export function drawTankGEC(x, y, s = 1, { flip = false, unBand = false, wiping = false, firing = false } = {}) {
    return `<g transform="translate(${x},${y}) scale(${flip ? -s : s},${s})">
    <ellipse cx="0" cy="22" rx="56" ry="7" fill="#0B0D10" opacity="0.46"/>
    <rect x="-48" y="4" width="96" height="17" rx="6" fill="#272D34" stroke="${C.ink}" stroke-width="1.8"/>
    ${[-36, -20, -4, 12, 28, 40].map((cx) => `<circle cx="${cx}" cy="13" r="5" fill="#525D68" stroke="${C.ink}" stroke-width="1"/>`).join("")}
    <polygon points="-46,4 -34,-12 40,-12 48,4" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="1.8"/>
    <polygon points="-24,-12 -18,-31 20,-31 26,-12" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="1.6"/>
    <rect x="-26" y="-26" width="8" height="9" fill="#586470" stroke="${C.ink}" stroke-width="1"/>
    <rect x="-32" y="-33" width="16" height="6" fill="${C.cMid}"/>
    ${unBand ? `<rect x="-22" y="-21" width="${wiping ? 28 : 45}" height="7" fill="${C.unBlue}" opacity="${wiping ? 0.65 : 0.92}"/>` : ""}
    <rect x="-30" y="-27" width="14" height="5" fill="${C.brass}" opacity="0.85"/>
    <rect x="24" y="-26" width="66" height="5" fill="#3B4650" stroke="${C.ink}" stroke-width="1.4"/>
    <rect x="86" y="-29" width="8" height="11" fill="#1F252C"/>
    ${firing ? `<polygon points="94,-24 148,-36 124,-24 156,-12 94,-20" fill="${C.cWhite}" opacity="0.95"/>
    <circle cx="106" cy="-24" r="18" fill="url(#glow-amber)" opacity="0.8"/>` : ""}
  </g>`;
}

/** Sleek low-slung NALF wedge ambush car. */
export function drawWedgeCarNALF(x, y, s = 1, { flip = false, smoke = false } = {}) {
    return `<g transform="translate(${x},${y}) scale(${flip ? -s : s},${s})">
    ${smoke ? `<ellipse cx="-38" cy="6" rx="34" ry="16" fill="#C4C9CE" opacity="0.52"/>` : ""}
    <polygon points="-44,8 -28,-10 18,-10 46,6 42,14 -44,14" fill="${C.desertSand}" stroke="${C.ink}" stroke-width="1.8"/>
    <polygon points="-24,-10 -8,-18 14,-18 22,-10" fill="${C.nalfPlate}" stroke="${C.ink}" stroke-width="1.4"/>
    <rect x="-12" y="-12" width="18" height="4" fill="${C.vermilion}"/>
    <line x1="8" y1="-15" x2="34" y2="-20" stroke="${C.ink}" stroke-width="3"/>
    <circle cx="-26" cy="14" r="9" fill="#1B1F24" stroke="${C.ink}" stroke-width="2"/>
    <circle cx="-26" cy="14" r="4" fill="${C.nalfChrome}"/>
    <circle cx="24" cy="14" r="9" fill="#1B1F24" stroke="${C.ink}" stroke-width="2"/>
    <circle cx="24" cy="14" r="4" fill="${C.nalfChrome}"/>
  </g>`;
}

/** Broad-shouldered UNCC heavy crystal harvester with glowing cyan rear bin. */
export function drawHarvester(x, y, s = 1, { flip = false } = {}) {
    return `<g transform="translate(${x},${y}) scale(${flip ? -s : s},${s})">
    <ellipse cx="0" cy="34" rx="76" ry="10" fill="#0B0D10" opacity="0.5"/>
    <rect x="-66" y="10" width="132" height="24" rx="9" fill="#1E2320" stroke="${C.ink}" stroke-width="2"/>
    <polygon points="-64,10 -58,-34 10,-34 18,10" fill="${C.unPlate}" stroke="${C.ink}" stroke-width="2"/>
    <polygon points="-56,-32 6,-32 2,-52 -46,-46" fill="url(#crystal-grad)" stroke="${C.cAbyss}" stroke-width="1.4"/>
    <rect x="14" y="-22" width="38" height="32" fill="${C.unLight}" stroke="${C.ink}" stroke-width="2"/>
    <rect x="24" y="-14" width="20" height="12" fill="#89B3C7" stroke="${C.ink}" stroke-width="1"/>
    <polygon points="52,4 82,16 82,30 52,24" fill="${C.brass}" stroke="${C.ink}" stroke-width="1.6"/>
    <rect x="-26" y="-8" width="22" height="7" fill="${C.unBlue}"/>
    ${[-48, -28, -8, 12, 32, 50].map((cx) => `<circle cx="${cx}" cy="22" r="7" fill="#464E46" stroke="${C.ink}" stroke-width="1.4"/>`).join("")}
  </g>`;
}

/** Tapered Alpine Crystal Power Tower (Geneva, 4.6/5.1/5.2). */
export function drawPowerTower(x, y, s = 1, { lit = true, cutaway = false, domeOpen = false } = {}) {
    return `<g transform="translate(${x},${y}) scale(${s})">
    ${lit ? `<ellipse cx="0" cy="-118" rx="68" ry="80" fill="url(#glow-cyan)" opacity="0.62"/>` : ""}
    <polygon points="-44,0 -20,-152 20,-152 44,0" fill="${C.concrete}" stroke="${C.ink}" stroke-width="2"/>
    <polygon points="-44,0 -10,-152 -20,-152" fill="#AEB8C2" opacity="0.6"/>
    <polygon points="10,-152 44,0 20,-152" fill="${C.concreteShade}" opacity="0.72"/>
    ${cutaway ? `<rect x="-22" y="-108" width="44" height="58" fill="${C.gecDark}" stroke="${C.copper}" stroke-width="2"/>
      <ellipse cx="0" cy="-82" rx="16" ry="8" fill="none" stroke="${C.cBright}" stroke-width="4"/>
      <circle cx="0" cy="-82" r="5" fill="${C.cWhite}"/>` : `<rect x="-12" y="-118" width="24" height="44" rx="2" fill="${lit ? C.cBright : C.cAbyss}" stroke="${C.ink}" stroke-width="1.4"/>`}
    ${domeOpen ? `<path d="M-28,-152 Q-48,-178 -36,-196" fill="none" stroke="${C.gecIvory}" stroke-width="8"/>
      <path d="M28,-152 Q48,-178 36,-196" fill="none" stroke="${C.gecIvory}" stroke-width="8"/>
      <ellipse cx="0" cy="-154" rx="24" ry="8" fill="${C.cWhite}"/>` : `<path d="M-26,-152 Q0,-196 26,-152 Z" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="1.8"/>
      <circle cx="0" cy="-170" r="${lit ? 11 : 6}" fill="${lit ? C.cWhite : "#3B4650"}"/>`}
    <line x1="-26" y1="-44" x2="26" y2="-44" stroke="${C.ink}" stroke-width="2"/>
    <line x1="-20" y1="-128" x2="20" y2="-128" stroke="${C.ink}" stroke-width="2"/>
  </g>`;
}

/** Stylized mid-century newspaper front page card. */
export function drawNewspaper(x, y, w, h, rot, masthead, headline, { sub = "", accent = C.vermilion, photo = "sky" } = {}) {
    const headlineScale = headline.length >= 15 ? 0.088 : headline.length >= 11 ? 0.10 : 0.115;
    const mastheadScale = masthead.length >= 16 ? 0.058 : 0.068;
    return `<g transform="translate(${x},${y}) rotate(${rot})">
    <rect x="${-w / 2 + 6}" y="${-h / 2 + 8}" width="${w}" height="${h}" fill="#0B0D10" opacity="0.48"/>
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${C.newsprint}" stroke="${C.newsprintInk}" stroke-width="2"/>
    <line x1="${-w / 2 + 12}" y1="${-h / 2 + 34}" x2="${w / 2 - 12}" y2="${-h / 2 + 34}" stroke="${C.newsprintInk}" stroke-width="2.2"/>
    <line x1="${-w / 2 + 12}" y1="${-h / 2 + 38}" x2="${w / 2 - 12}" y2="${-h / 2 + 38}" stroke="${C.newsprintInk}" stroke-width="0.9"/>
    <text x="0" y="${-h / 2 + 26}" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="${Math.max(11, Math.round(w * mastheadScale))}" letter-spacing="0.8" fill="${C.newsprintInk}">${esc(masthead)}</text>
    <text x="0" y="${-h / 2 + 66}" text-anchor="middle" font-family="'Barlow Condensed', 'Bahnschrift', sans-serif" font-weight="700" font-size="${Math.max(16, Math.round(w * headlineScale))}" fill="${accent}">${esc(headline)}</text>
    <rect x="${-w / 2 + 16}" y="${-h / 2 + 80}" width="${w - 32}" height="${Math.round(h * 0.36)}" fill="${photo === "sky" ? "#1E3A54" : photo === "trucks" ? "#1D242C" : "#3E4348"}" stroke="${C.newsprintInk}" stroke-width="1.2"/>
    ${photo === "sky" ? `<ellipse cx="0" cy="${-h / 2 + 114}" rx="${w * 0.24}" ry="26" fill="${C.cBright}" opacity="0.65"/><rect x="-7" y="${-h / 2 + 114}" width="14" height="${Math.round(h * 0.2)}" fill="${C.cWhite}"/>` :
      photo === "trucks" ? `<rect x="${-w * 0.32}" y="${-h / 2 + 102}" width="26" height="44" fill="#8C96A0"/><rect x="${-w * 0.08}" y="${-h / 2 + 114}" width="52" height="26" fill="#2A323A"/><circle cx="${w * 0.02}" cy="${-h / 2 + 126}" r="10" fill="${C.cBright}"/>` :
      `<circle cx="${-w * 0.14}" cy="${-h / 2 + 118}" r="14" fill="#1C1E22"/><circle cx="${w * 0.06}" cy="${-h / 2 + 116}" r="14" fill="#2E3236"/><circle cx="${w * 0.22}" cy="${-h / 2 + 122}" r="12" fill="#1A1C20"/>`}
    ${sub ? `<text x="0" y="${h / 2 - 48}" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" fill="${C.newsprintInk}">${esc(sub)}</text>` : ""}
    ${Array.from({ length: 3 }, (_, i) => `<line x1="${-w / 2 + 16}" y1="${h / 2 - 34 + i * 10}" x2="${w / 2 - 16}" y2="${h / 2 - 34 + i * 10}" stroke="${C.newsprintInk}" stroke-opacity="0.45" stroke-width="2"/>`).join("")}
  </g>`;
}

/** Clean silhouette figure (chemist, fisherman, child, soldier, imam, priest, clerk). */
export function drawPerson(x, y, s = 1, { coat = "#2B323A", head = "#C4A488", hat = "none", prop = "none", seated = false } = {}) {
    const legH = seated ? 18 : 34;
    const hatEl =
        hat === "helmet" ? `<path d="M-11,-58 Q0,-70 11,-58 Z" fill="${C.unBlue}" stroke="${C.ink}" stroke-width="1.2"/>` :
        hat === "turban" ? `<ellipse cx="0" cy="-62" rx="12" ry="7" fill="${C.cream}" stroke="${C.ink}" stroke-width="1.2"/>` :
        hat === "kufi" ? `<rect x="-9" y="-66" width="18" height="8" rx="3" fill="${C.cream}" stroke="${C.ink}" stroke-width="1"/>` :
        hat === "fez" ? `<polygon points="-8,-60 -6,-72 6,-72 8,-60" fill="${C.vermilion}" stroke="${C.ink}" stroke-width="1"/>` :
        hat === "hood" ? `<path d="M-12,-48 Q0,-72 12,-48 Z" fill="${coat}" stroke="${C.ink}" stroke-width="1.2"/>` : "";
    const propEl =
        prop === "clipboard" ? `<rect x="10" y="-34" width="12" height="16" fill="${C.cream}" stroke="${C.ink}" stroke-width="1"/>` :
        prop === "rifle" ? `<line x1="14" y1="-54" x2="20" y2="2" stroke="${C.ink}" stroke-width="3"/>` :
        prop === "lamp" ? `<circle cx="16" cy="-24" r="7" fill="${C.amberLit}" stroke="${C.ink}" stroke-width="1.2"/>` : "";
    return `<g transform="translate(${x},${y}) scale(${s})">
    <path d="M-14,-44 Q0,-50 14,-44 L18,-4 L-18,-4 Z" fill="${coat}" stroke="${C.ink}" stroke-width="1.4"/>
    <rect x="-12" y="-4" width="10" height="${legH}" fill="#1E2228"/>
    <rect x="2" y="-4" width="10" height="${legH}" fill="#1E2228"/>
    <circle cx="0" cy="-55" r="10" fill="${head}" stroke="${C.ink}" stroke-width="1.2"/>
    ${hatEl}${propEl}
  </g>`;
}

/** Stylized Mediterranean & North Africa landmass for theater maps (1.3, 4.2). */
export function drawMedMap(x = 0, y = 0, w = 1280, h = 720, { stipple = false, doubled = false } = {}) {
    return `<g transform="translate(${x},${y}) scale(${w / 1280},${h / 720})">
    <rect width="1280" height="720" fill="#182A38"/>
    <!-- Europe coastline -->
    <path d="M0,0 L1280,0 L1280,260 L1140,255 L1035,280 L940,220 L845,250 L770,210 L690,265 L615,245 L535,275 L465,240 L375,275 L290,260 L220,305 L125,275 L0,300 Z" fill="#3B423A" stroke="#7E887B" stroke-width="1.6"/>
    <!-- North Africa / Levant / Arabia -->
    <path d="M0,380 L165,375 L290,348 L395,382 L505,405 L635,380 L765,392 L855,342 L955,365 L1045,425 L1175,405 L1280,455 L1280,720 L0,720 Z" fill="#6F6049" stroke="#A69473" stroke-width="1.6"/>
    <!-- Cyprus & Crete accents -->
    <ellipse cx="785" cy="312" rx="18" ry="6" fill="#5D584B"/>
    <ellipse cx="675" cy="306" rx="26" ry="7" fill="#5D584B"/>
    <!-- Alps ridgeline -->
    <path d="M460,152 L530,118 L600,148 L675,112 L750,150" fill="none" stroke="#B9C3CC" stroke-width="4" opacity="0.65"/>
    ${stipple ? `<ellipse cx="520" cy="408" rx="${doubled ? 94 : 46}" ry="${doubled ? 58 : 28}" fill="url(#map-stipple)" stroke="${C.cBright}" stroke-width="1.5"/>
    <ellipse cx="888" cy="354" rx="${doubled ? 68 : 34}" ry="${doubled ? 44 : 22}" fill="url(#map-stipple)" stroke="${C.cBright}" stroke-width="1.2"/>` : ""}
  </g>`;
}

/** Simplified world map projection (Robinson-like stylized continents) for 1.3 and 5.5. */
export function drawWorldMap(x = 0, y = 0, w = 1280, h = 720, { bloom = "1948" } = {}) {
    const land = "#555148";
    const stroke = "#8B8575";
    const spread = bloom === "2049" ? 1 : 0;
    return `<g transform="translate(${x},${y}) scale(${w / 1280},${h / 720})">
    <rect width="1280" height="720" fill="#132230"/>
    <!-- Graticule -->
    <g stroke="#38BDF8" stroke-opacity="0.12" stroke-width="0.9">
      ${[160, 320, 480, 640, 800, 960, 1120].map((gx) => `<line x1="${gx}" y1="0" x2="${gx}" y2="720"/>`).join("")}
      ${[120, 240, 360, 480, 600].map((gy) => `<line x1="0" y1="${gy}" x2="1280" y2="${gy}"/>`).join("")}
    </g>
    <!-- North America -->
    <path d="M90,130 L285,95 L385,165 L350,255 L295,310 L255,345 L215,320 L165,255 L110,195 Z" fill="${land}" stroke="${stroke}" stroke-width="1.5"/>
    <!-- South America -->
    <path d="M275,365 L360,385 L415,465 L370,585 L320,645 L285,570 L270,455 Z" fill="${land}" stroke="${stroke}" stroke-width="1.5"/>
    <!-- Europe -->
    <path d="M555,115 L715,95 L765,165 L710,235 L620,248 L560,220 L540,165 Z" fill="${land}" stroke="${stroke}" stroke-width="1.5"/>
    <!-- Africa -->
    <path d="M545,268 L705,262 L765,335 L735,485 L675,585 L615,540 L575,425 L525,355 Z" fill="${land}" stroke="${stroke}" stroke-width="1.5"/>
    <!-- Asia -->
    <path d="M725,110 L1085,95 L1165,195 L1120,305 L1035,385 L920,375 L845,330 L745,270 Z" fill="${land}" stroke="${stroke}" stroke-width="1.5"/>
    <!-- Australia -->
    <path d="M1015,465 L1145,455 L1185,545 L1115,595 L1015,565 Z" fill="${land}" stroke="${stroke}" stroke-width="1.5"/>
    <!-- Vitrification overlays -->
    ${spread ? `
      <ellipse cx="645" cy="340" rx="145" ry="118" fill="#4CB8FF" fill-opacity="0.34"/>
      <ellipse cx="660" cy="310" rx="85" ry="62" fill="#D94B3D" fill-opacity="0.32"/>
      <ellipse cx="945" cy="315" rx="185" ry="102" fill="#4CB8FF" fill-opacity="0.30"/>
      <ellipse cx="920" cy="325" rx="108" ry="58" fill="#E89D24" fill-opacity="0.30"/>
      <ellipse cx="290" cy="290" rx="125" ry="82" fill="#4CB8FF" fill-opacity="0.28"/>
      <ellipse cx="330" cy="460" rx="95" ry="115" fill="#E89D24" fill-opacity="0.25"/>
      <ellipse cx="1090" cy="520" rx="96" ry="68" fill="#4CB8FF" fill-opacity="0.30"/>
      <!-- Northern untouched sanctuaries -->
      <ellipse cx="635" cy="148" rx="48" ry="20" fill="#7C8E68" fill-opacity="0.45"/>
      <circle cx="632" cy="212" r="9" fill="#E0F7FF" stroke="#0C4A6E" stroke-width="2"/>
    ` : `
      <circle cx="655" cy="296" r="24" fill="${C.cCore}" fill-opacity="0.45" stroke="${C.vermilion}" stroke-width="2.2"/>
      <circle cx="775" cy="285" r="18" fill="${C.cCore}" fill-opacity="0.42" stroke="${C.vermilion}" stroke-width="2"/>
      <circle cx="910" cy="312" r="22" fill="${C.cCore}" fill-opacity="0.42" stroke="${C.vermilion}" stroke-width="2"/>
    `}
  </g>`;
}
