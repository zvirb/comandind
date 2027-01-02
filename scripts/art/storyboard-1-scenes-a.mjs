/**
 * Storyboard I SVG Scene Renderers — Acts I, II & III (Panels 1.1 through 3.4, 13 panels).
 */
import {
    C, wrapPanel, drawEmptyChair, drawWhiteCoat, drawTeaGlass, drawCompass,
    drawCrystalCluster, drawTankUN, drawTankGEC, drawWedgeCarNALF, drawHarvester,
    drawNewspaper, drawPerson, drawWorldMap
} from "./storyboard-1-primitives.mjs";

export const SCENES_A = {
    // Panel 1.1 — Blue Streaks Over Marsa Zarqa
    "1.1": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-newsreel)"/>
  <!-- Horizon cyan glow from falling bolide -->
  <ellipse cx="980" cy="390" rx="420" ry="180" fill="url(#glow-cyan)" opacity="0.7"/>
  <!-- Stars -->
  <g fill="#DCE6EE" opacity="0.55">
    ${[[120, 70], [260, 110], [410, 62], [580, 95], [730, 58], [890, 128], [1120, 78], [1190, 165], [340, 185], [640, 160]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4"/>`).join("")}
  </g>
  <!-- Dramatic cyan-white bolide streaks cutting sky -->
  <g stroke-linecap="round">
    <line x1="120" y1="20" x2="1010" y2="352" stroke="${C.cCore}" stroke-width="26" opacity="0.18"/>
    <line x1="180" y1="42" x2="1015" y2="352" stroke="${C.cBright}" stroke-width="11" opacity="0.55"/>
    <line x1="250" y1="68" x2="1018" y2="352" stroke="${C.cWhite}" stroke-width="4"/>
    <line x1="60" y1="120" x2="820" y2="345" stroke="${C.cOzone}" stroke-width="10" opacity="0.28"/>
    <line x1="120" y1="138" x2="825" y2="346" stroke="${C.cWhite}" stroke-width="2.5"/>
    <circle cx="1018" cy="352" r="24" fill="${C.cWhite}"/>
    <circle cx="1018" cy="352" r="78" fill="url(#glow-cyan)"/>
  </g>
  <!-- Distant limestone ridge -->
  <polygon points="0,420 260,365 560,398 840,340 1070,360 1280,330 1280,520 0,520" fill="#2A3038"/>
  <!-- Harbour sea & boats -->
  <rect x="0" y="458" width="1280" height="84" fill="#182734"/>
  <path d="M840,478 L930,478 L915,492 L855,492 Z" fill="#14181D"/>
  <line x1="885" y1="478" x2="885" y2="438" stroke="#14181D" stroke-width="2.5"/>
  <circle cx="885" cy="472" r="3" fill="${C.amberLit}"/>
  <path d="M1040,486 L1120,486 L1108,498 L1052,498 Z" fill="#14181D"/>
  <!-- Marsa Zarqa flat rooftops + minaret -->
  <g fill="#22252A" stroke="#4D5E6B" stroke-width="1.2">
    <rect x="0" y="490" width="220" height="230"/>
    <rect x="200" y="455" width="240" height="265"/>
    <rect x="415" y="505" width="220" height="215"/>
    <rect x="615" y="470" width="190" height="250"/>
    <rect x="780" y="520" width="500" height="200"/>
    <!-- Minaret silhouette catching cyan rim light -->
    <rect x="520" y="295" width="32" height="215" fill="#20262E" stroke="${C.cBright}" stroke-width="1.4"/>
    <path d="M514,295 Q536,248 558,295 Z" fill="#20262E" stroke="${C.cBright}" stroke-width="1.4"/>
    <line x1="536" y1="248" x2="536" y2="230" stroke="${C.cBright}" stroke-width="2"/>
  </g>
  <!-- Warm oil-lamp windows (small against cyan horizon) -->
  <g fill="${C.amber}">
    <rect x="260" y="520" width="18" height="22"/><rect x="330" y="540" width="18" height="22"/>
    <rect x="680" y="535" width="16" height="20"/><rect x="92" y="555" width="18" height="22"/>
  </g>
  <circle cx="269" cy="531" r="24" fill="url(#glow-amber)" opacity="0.45"/>
  <!-- Rooftop family silhouettes pointing -->
  ${drawPerson(295, 456, 1.35, { coat: "#1B2026", head: "#30363E", hat: "kufi" })}
  ${drawPerson(365, 466, 0.92, { coat: "#1D2228", head: "#30363E" })}
  <line x1="308" y1="414" x2="386" y2="365" stroke="#1B2026" stroke-width="6" stroke-linecap="round"/>
  <!-- Foreground spinning compass inset -->
  <g transform="translate(1060,548)">
    <rect x="-126" y="-82" width="252" height="164" rx="4" fill="#0B0D10" fill-opacity="0.88" stroke="${C.brass}" stroke-width="2"/>
    ${drawCompass(-46, 0, 52, 62, { spinning: true })}
    <text x="20" y="-22" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="13" fill="${C.cBright}">03:18 UTC</text>
    <text x="20" y="2" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cream}">MAG DRIFT</text>
    <text x="20" y="20" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.amberLit}">±180° SPIN</text>
    <text x="20" y="42" font-family="'IBM Plex Mono', monospace" font-size="10" fill="#A9B8C8">MARSA ZARQA</text>
  </g>
`),

    // Panel 1.2 — The Floating Magnet
    "1.2": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-lab)"/>
  <!-- Tall Geneva laboratory window looking onto night -->
  <rect x="780" y="40" width="440" height="390" fill="#0F1C2A" stroke="#4D555E" stroke-width="8"/>
  <line x1="1000" y1="40" x2="1000" y2="430" stroke="#4D555E" stroke-width="6"/>
  <line x1="780" y1="240" x2="1220" y2="240" stroke="#4D555E" stroke-width="6"/>
  <!-- Windowsill sprouting 3 tiny new crystals from dust -->
  <rect x="760" y="422" width="480" height="24" fill="#5D646B" stroke="${C.ink}" stroke-width="2"/>
  <ellipse cx="940" cy="422" rx="90" ry="12" fill="url(#glow-cyan)" opacity="0.5"/>
  ${drawCrystalCluster(885, 422, 0.34, { shards: 3 })}
  ${drawCrystalCluster(965, 422, 0.25, { shards: 3 })}
  ${drawCrystalCluster(1035, 422, 0.28, { shards: 3 })}
  <!-- Hanging warm tungsten lab lamp -->
  <line x1="420" y1="0" x2="420" y2="112" stroke="#181C22" stroke-width="4"/>
  <polygon points="365,148 475,148 446,112 394,112" fill="#2A3238" stroke="${C.brass}" stroke-width="2"/>
  <polygon points="365,148 475,148 640,480 200,480" fill="url(#glow-amber)" opacity="0.16"/>
  <!-- Far boiler roaring on crystal thumbnail -->
  <rect x="64" y="210" width="160" height="250" rx="28" fill="#323940" stroke="${C.ink}" stroke-width="2"/>
  <rect x="112" y="310" width="64" height="58" rx="6" fill="#0C2233" stroke="${C.copper}" stroke-width="2"/>
  <ellipse cx="144" cy="340" rx="26" ry="20" fill="${C.cBright}" opacity="0.88"/>
  <rect x="110" y="130" width="68" height="84" fill="#2A3036" stroke="${C.ink}" stroke-width="2"/>
  <!-- Safe in corner with thick report locked away -->
  <rect x="1080" y="470" width="140" height="190" rx="4" fill="#2D353C" stroke="${C.ink}" stroke-width="2.5"/>
  <circle cx="1150" cy="560" r="24" fill="${C.brass}" stroke="${C.ink}" stroke-width="2"/>
  <text x="1150" y="510" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cream}">ARCHIVE</text>
  <!-- Mahogany laboratory bench -->
  <polygon points="40,470 960,470 1060,655 0,655" fill="${C.mahogany}" stroke="${C.ink}" stroke-width="2.5"/>
  <rect x="0" y="655" width="1060" height="65" fill="${C.mahoganyDark}"/>
  <!-- Lead tray & Cherenkovite slab -->
  <ellipse cx="445" cy="495" rx="210" ry="70" fill="url(#glow-cyan)" opacity="0.72"/>
  <polygon points="320,510 560,510 595,552 285,552" fill="${C.lead}" stroke="${C.ink}" stroke-width="2"/>
  <polygon points="355,522 525,522 540,486 435,470 365,488" fill="url(#crystal-grad)" stroke="${C.cAbyss}" stroke-width="1.5"/>
  <!-- Floating steel magnet hovering above crystal -->
  <g transform="translate(445,355)">
    <ellipse cx="0" cy="70" rx="42" ry="8" fill="${C.cBright}" opacity="0.35"/>
    <path d="M-38,24 L-38,-22 A38,38 0 0,1 38,-22 L38,24 L20,24 L20,-20 A20,20 0 0,0 -20,-20 L-20,24 Z" fill="#8C96A0" stroke="${C.ink}" stroke-width="2"/>
    <rect x="-38" y="8" width="18" height="16" fill="${C.vermilion}"/>
    <rect x="20" y="8" width="18" height="16" fill="${C.unBlue}"/>
    <path d="M-56,36 Q0,56 56,36" fill="none" stroke="${C.cBright}" stroke-width="1.5" stroke-dasharray="5 5"/>
  </g>
  <!-- Zero-loss meter & single glowing lamp -->
  <rect x="615" y="418" width="110" height="84" rx="4" fill="#1D2228" stroke="${C.brass}" stroke-width="2"/>
  <path d="M635,476 A35,35 0 0,1 705,476" fill="none" stroke="${C.cream}" stroke-width="2"/>
  <line x1="670" y1="476" x2="642" y2="452" stroke="${C.vermilion}" stroke-width="2.5"/>
  <text x="670" y="494" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cBright}">0.00 Ω</text>
  <line x1="540" y1="496" x2="615" y2="478" stroke="${C.cOzone}" stroke-width="3"/>
  <!-- Two reports: thin WARNING + thick report -->
  <g transform="translate(175,552) rotate(-6)">
    <rect x="-56" y="-34" width="112" height="68" fill="${C.newsprint}" stroke="${C.ink}" stroke-width="1.6"/>
    <text x="0" y="-10" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="16" fill="${C.vermilion}">WARNING</text>
    <line x1="-40" y1="4" x2="40" y2="4" stroke="${C.ink}" stroke-width="2"/>
    <line x1="-40" y1="14" x2="28" y2="14" stroke="${C.ink}" stroke-width="2"/>
  </g>
  <!-- Chief chemist placing white coat round young assistant's shoulders -->
  ${drawPerson(795, 595, 2.0, { coat: "#2C333B", head: "#C7A78B" })}
  ${drawWhiteCoat(795, 520, 1.35, { draped: true, burnedSleeve: true })}
  <text x="885" y="472" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cEdge}">DUST → NEW CRYSTALS</text>
`),

    // Panel 1.3 — The Blue Sickness
    "1.3": (panel) => wrapPanel(panel, `
  <!-- Left half: UN health tent interior -->
  <rect x="0" y="0" width="640" height="720" fill="#232924"/>
  <polygon points="0,0 640,0 590,150 50,150" fill="#464E46" stroke="${C.ink}" stroke-width="2"/>
  <ellipse cx="320" cy="180" rx="220" ry="200" fill="url(#glow-amber)" opacity="0.24"/>
  <circle cx="320" cy="145" r="14" fill="${C.amberLit}"/>
  <!-- Cots with patients bearing fine blue flecks -->
  ${[105, 315].map((x) => `<g transform="translate(${x},385)">
    <rect x="-20" y="25" width="210" height="16" fill="#525C50" stroke="${C.ink}" stroke-width="1.6"/>
    <rect x="-10" y="41" width="10" height="44" fill="#222723"/><rect x="170" y="41" width="10" height="44" fill="#222723"/>
    <rect x="0" y="8" width="185" height="22" rx="6" fill="#CFC9BA"/>
    <circle cx="24" cy="4" r="14" fill="#B69678"/>
    <circle cx="110" cy="14" r="2.2" fill="${C.cBright}"/><circle cx="122" cy="18" r="1.8" fill="${C.cCore}"/><circle cx="130" cy="12" r="2" fill="${C.cWhite}"/>
  </g>`).join("")}
  <!-- UN Doctor -->
  ${drawPerson(470, 520, 1.8, { coat: C.cream, head: "#C4A488", prop: "clipboard" })}
  <!-- Table with crystallized wheat & goat horn -->
  <rect x="82" y="542" width="265" height="18" fill="${C.wood}" stroke="${C.ink}" stroke-width="2"/>
  <rect x="100" y="560" width="12" height="90" fill="${C.woodDark}"/>
  <rect x="315" y="560" width="12" height="90" fill="${C.woodDark}"/>
  ${drawCrystalCluster(160, 542, 0.36, { shards: 4 })}
  <path d="M245,542 Q265,500 296,506 Q278,525 270,542 Z" fill="url(#crystal-grad)" stroke="${C.cAbyss}" stroke-width="1.2"/>
  <!-- Right half: Security Council glass wall map & EMPTY CHAIR -->
  <rect x="640" y="0" width="640" height="720" fill="#131C26"/>
  ${drawWorldMap(640, 62, 640, 360, { bloom: "1948" })}
  <rect x="640" y="62" width="640" height="360" fill="none" stroke="${C.brass}" stroke-width="3"/>
  <!-- Council chamber table -->
  <polygon points="680,520 1240,520 1265,640 655,640" fill="${C.mahogany}" stroke="${C.brass}" stroke-width="2"/>
  ${[740, 840, 1080, 1180].map((cx) => drawPerson(cx, 515, 0.95, { coat: "#28323D", head: "#C7A78B", seated: true })).join("")}
  <!-- Prominent EMPTY CHAIR at the Security Council table -->
  ${drawEmptyChair(960, 560, 1.35, { style: "wood", label: "BELT" })}
  <!-- Divider seam -->
  <line x1="640" y1="0" x2="640" y2="720" stroke="${C.brass}" stroke-width="4"/>
  <text x="664" y="42" font-family="'IBM Plex Mono', monospace" font-size="11.5" fill="${C.cream}">UN SECURITY COUNCIL · QUARANTINE VOTE</text>
`),

    // Panel 1.4 — The Cairo Walkout
    "1.4": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-newsreel)"/>
  <!-- Sunlit Cairo conference hall arched windows -->
  ${[140, 440, 740, 1040].map((wx) => `<path d="M${wx - 90},350 L${wx - 90},140 A90,90 0 0,1 ${wx + 90},140 L${wx + 90},350 Z" fill="#C9BC9C" fill-opacity="0.32" stroke="#6E6655" stroke-width="4"/>`).join("")}
  <rect x="0" y="350" width="1280" height="370" fill="#2A2824"/>
  <!-- Semicircle conference table with EMPTY CHAIRS where delegates walked out -->
  <path d="M130,455 Q640,340 1150,455 L1120,545 Q640,445 160,545 Z" fill="${C.wood}" stroke="${C.brass}" stroke-width="2.5"/>
  ${drawEmptyChair(360, 438, 1.15, { style: "wood" })}
  ${drawEmptyChair(495, 425, 1.15, { style: "wood" })}
  ${drawEmptyChair(635, 420, 1.15, { style: "wood" })}
  <!-- UN Delegate standing with prepared speech -->
  ${drawPerson(220, 505, 1.35, { coat: C.unMid, head: "#C4A488", prop: "clipboard" })}
  <!-- GEC Commissioner quietly sliding charter forward -->
  ${drawPerson(1025, 500, 1.35, { coat: C.gecIvory, head: "#C4A488" })}
  <rect x="945" y="458" width="54" height="26" transform="rotate(-10 972 471)" fill="${C.cream}" stroke="${C.copper}" stroke-width="1.5"/>
  <!-- Multi-faith delegates walking out side by side -->
  ${drawPerson(410, 625, 1.55, { coat: "#2E353D", head: "#9A7454", hat: "turban" })}
  ${drawPerson(500, 625, 1.55, { coat: "#1B1E24", head: "#A68262", hat: "kufi" })}
  ${drawPerson(590, 625, 1.55, { coat: "#8C633A", head: "#8E6444" })}
  ${drawPerson(680, 625, 1.55, { coat: "#3A3B3F", head: "#B08B6B", hat: "fez" })}
  <!-- Low fast car silhouette outside -->
  ${drawWedgeCarNALF(1100, 650, 0.85)}
  <!-- Twin spinning front pages: TERRORISTS / HEROES -->
  ${drawNewspaper(255, 215, 250, 300, -11, "NORTHERN DISPATCH", "TERRORISTS", { sub: "CAIRO WALKOUT", accent: C.vermilion, photo: "crowd" })}
  ${drawNewspaper(980, 205, 250, 300, 9, "THE CAIRO LANTERN", "HEROES", { sub: "BELT DECLARED FREE", accent: C.cDeep, photo: "crowd" })}
`),

    // Panel 1.5 — The Two Faces of Geneva
    "1.5": (panel) => wrapPanel(panel, `
  <!-- Upper level: Warm public press hall -->
  <rect x="0" y="0" width="1280" height="336" fill="#2A241E"/>
  <ellipse cx="640" cy="180" rx="520" ry="180" fill="url(#glow-amber)" opacity="0.28"/>
  <!-- CAUTION banner -->
  <rect x="330" y="34" width="620" height="66" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="3"/>
  <text x="640" y="80" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="44" letter-spacing="8" fill="${C.ink}">CAUTION</text>
  <!-- Commissioner at podium + camera flashbulbs -->
  <rect x="595" y="196" width="90" height="140" fill="${C.mahogany}" stroke="${C.brass}" stroke-width="2"/>
  ${drawPerson(640, 240, 1.35, { coat: "#2E353D", head: "#C8A98C" })}
  ${[[240, 210], [340, 250], [930, 205], [1040, 245]].map(([fx, fy]) => `<circle cx="${fx}" cy="${fy}" r="28" fill="url(#glow-amber)" opacity="0.8"/><circle cx="${fx}" cy="${fy}" r="6" fill="#FFFFFF"/>`).join("")}
  <!-- Concrete floor cutaway slab -->
  <rect x="0" y="334" width="1280" height="32" fill="${C.concrete}" stroke="${C.ink}" stroke-width="3"/>
  <rect x="0" y="334" width="1280" height="32" fill="url(#hatch)"/>
  <!-- Lower level: Clean stark white/slate secret basement lab -->
  <rect x="0" y="366" width="1280" height="354" fill="#182028"/>
  <rect x="200" y="376" width="220" height="14" fill="${C.cWhite}" opacity="0.8"/>
  <rect x="760" y="376" width="220" height="14" fill="${C.cWhite}" opacity="0.8"/>
  <!-- Wardrobe-sized flickering valve computer -->
  <rect x="92" y="425" width="220" height="235" rx="4" fill="#2A333D" stroke="${C.copper}" stroke-width="2.5"/>
  ${Array.from({ length: 18 }, (_, i) => `<circle cx="${126 + (i % 6) * 30}" cy="${468 + Math.floor(i / 6) * 36}" r="6" fill="${i % 3 === 0 ? C.cBright : i % 4 === 0 ? C.amberLit : "#495460"}"/>`).join("")}
  <line x1="115" y1="595" x2="290" y2="595" stroke="${C.cBright}" stroke-width="2"/>
  <text x="202" y="625" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cream}">11 MIN MAX</text>
  <!-- Smoking battery van prototype -->
  <g transform="translate(550,590)">
    <ellipse cx="0" cy="-65" rx="76" ry="38" fill="#8C96A0" opacity="0.45"/>
    <rect x="-110" y="-42" width="220" height="84" rx="12" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="2"/>
    <rect x="35" y="-32" width="60" height="34" fill="#687888"/>
    <rect x="-92" y="2" width="90" height="28" fill="#27313B" stroke="${C.cBright}" stroke-width="1.5"/>
    <circle cx="-68" cy="46" r="22" fill="#181D22" stroke="${C.ink}" stroke-width="2"/>
    <circle cx="68" cy="46" r="22" fill="#181D22" stroke="${C.ink}" stroke-width="2"/>
  </g>
  <!-- Glass flask of clear synthetic fuel + sand bucket -->
  <path d="M800,625 L822,555 L822,520 L842,520 L842,555 L864,625 Z" fill="${C.cEdge}" fill-opacity="0.52" stroke="${C.cWhite}" stroke-width="2"/>
  <rect x="886" y="592" width="46" height="44" fill="${C.vermilion}" stroke="${C.ink}" stroke-width="1.6"/>
  <text x="909" y="620" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="9" fill="${C.cream}">SAND</text>
  <!-- Demand chart shooting off the top of the paper -->
  <rect x="970" y="420" width="248" height="205" fill="${C.newsprint}" stroke="${C.ink}" stroke-width="2"/>
  <polyline points="992,602 1040,592 1085,576 1120,520 1152,395" fill="none" stroke="${C.vermilion}" stroke-width="5"/>
  <text x="1094" y="614" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.ink}">STOCK: 4 MONTHS</text>
`),

    // Panel 2.1 — The Concrete Belt
    "2.1": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-dawn)"/>
  <!-- Desert plain -->
  <polygon points="0,240 1280,220 1280,720 0,720" fill="url(#sand-grad)"/>
  <!-- Glowing crystal seams inside the quarantine basin -->
  <ellipse cx="440" cy="280" rx="220" ry="44" fill="url(#glow-cyan)" opacity="0.55"/>
  ${drawCrystalCluster(240, 290, 0.5, { shards: 5 })}
  ${drawCrystalCluster(530, 278, 0.45, { shards: 4 })}
  <!-- Miles-long stepped concrete blast wall + hexagonal pillboxes -->
  <polygon points="0,382 1280,256 1280,352 0,492" fill="url(#concrete-grad)" stroke="${C.ink}" stroke-width="2.5"/>
  ${[140, 460, 780, 1080].map((px, i) => {
      const py = 415 - i * 32;
      return `<g transform="translate(${px},${py})">
      <polygon points="-36,0 -20,-42 20,-42 36,0 26,38 -26,38" fill="${C.concreteShade}" stroke="${C.ink}" stroke-width="2"/>
      <rect x="-18" y="-26" width="36" height="8" fill="${C.ink}"/>
      <line x1="-10" y1="-42" x2="-10" y2="-66" stroke="${C.ink}" stroke-width="4"/>
      <line x1="10" y1="-42" x2="10" y2="-66" stroke="${C.ink}" stroke-width="4"/>
    </g>`;
  }).join("")}
  <!-- Approaching UNCC columns (dust trails + tanks) -->
  ${drawTankUN(910, 465, 0.85)}
  ${drawTankUN(1080, 442, 0.78)}
  <!-- Marsa Zarqa villagers walking out with goats & carried door -->
  <g transform="translate(520,560)">
    <rect x="0" y="-42" width="120" height="44" fill="${C.wood}" stroke="${C.ink}" stroke-width="1.5"/>
    ${drawPerson(16, 42, 1.0, { coat: "#4A4138", head: "#9A7454", hat: "kufi" })}
    ${drawPerson(108, 42, 0.96, { coat: "#5C4E3C", head: "#9A7454" })}
  </g>
  ${drawPerson(710, 595, 1.05, { coat: C.unMid, head: "#C4A488", hat: "helmet" })}
  ${drawPerson(770, 598, 1.02, { coat: "#6C5642", head: "#9A7454" })}
  <!-- Foreground UN commander on boat crate holding Marsa Zarqa TEA GLASS -->
  <g transform="translate(230,575)">
    <rect x="-56" y="-4" width="112" height="58" fill="${C.wood}" stroke="${C.ink}" stroke-width="2"/>
    ${drawPerson(-16, 0, 1.65, { coat: C.unPlate, head: "#C7A78B", hat: "helmet", seated: true })}
    ${drawTeaGlass(48, -18, 1.35)}
    ${drawPerson(118, 36, 1.45, { coat: "#5A4E42", head: "#9B7656", hat: "kufi" })}
    ${drawPerson(176, 42, 1.02, { coat: "#4D463E", head: "#9B7656" })}
  </g>
  <rect x="30" y="28" width="250" height="26" fill="#0B0D10" fill-opacity="0.78" stroke="${C.brass}" stroke-width="1.2"/>
  <text x="42" y="45" font-family="'IBM Plex Mono', monospace" font-size="11.5" fill="${C.cream}">SECTOR FOUR · EVACUATION LINE</text>
`),

    // Panel 2.2 — Harvester Raid at Dusk
    "2.2": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-dusk)"/>
  <circle cx="940" cy="280" r="110" fill="url(#glow-amber)" opacity="0.65"/>
  <!-- Desert dunes & wadi ridges -->
  <polygon points="0,330 340,295 720,350 1050,290 1280,320 1280,720 0,720" fill="#7D5B3E"/>
  <polygon points="0,415 1280,370 1280,720 0,720" fill="#5A422E"/>
  <!-- Dust haul road -->
  <polygon points="0,470 1280,410 1280,520 0,625" fill="#9E7E58" opacity="0.65"/>
  <!-- UNCC heavy harvester with glowing cyan rear bin -->
  <ellipse cx="645" cy="450" rx="180" ry="70" fill="url(#glow-cyan)" opacity="0.32"/>
  ${drawHarvester(690, 468, 1.65)}
  <!-- Four sleek low-slung NALF wedge ambush cars bursting through oil smoke -->
  ${drawWedgeCarNALF(190, 560, 1.32, { smoke: true })}
  ${drawWedgeCarNALF(395, 595, 1.18, { smoke: true })}
  ${drawWedgeCarNALF(960, 540, 1.15, { flip: true, smoke: true })}
  ${drawWedgeCarNALF(1105, 590, 1.25, { flip: true, smoke: true })}
  <!-- Rolling white oil-smoke plumes -->
  <g fill="#E2DCD0" opacity="0.36">
    <ellipse cx="145" cy="545" rx="95" ry="38"/><ellipse cx="330" cy="585" rx="85" ry="32"/>
    <ellipse cx="1025" cy="525" rx="92" ry="35"/>
  </g>
  <!-- Crisp tracer streams -->
  <g stroke="${C.amberLit}" stroke-width="2.6" stroke-dasharray="28 16">
    <line x1="250" y1="535" x2="620" y2="462"/>
    <line x1="445" y1="572" x2="670" y2="482"/>
    <line x1="920" y1="518" x2="735" y2="465"/>
  </g>
`),

    // Panel 2.3 — The First Crack
    "2.3": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-rain)"/>
  <!-- Damp ground -->
  <rect x="0" y="470" width="1280" height="250" fill="#464E4A"/>
  <!-- Concrete wall pushed outward & cracked down centre -->
  <polygon points="0,205 560,215 620,490 0,490" fill="url(#concrete-grad)" stroke="${C.ink}" stroke-width="2.5"/>
  <polygon points="690,212 1280,205 1280,490 650,490" fill="url(#concrete-grad)" stroke="${C.ink}" stroke-width="2.5"/>
  <!-- Shattered fissure -->
  <polygon points="560,215 690,212 650,490 620,490" fill="#101820"/>
  <!-- Towering jagged cyan Blueglass erupting through wet apron -->
  <ellipse cx="645" cy="390" rx="260" ry="180" fill="url(#glow-cyan)" opacity="0.72"/>
  ${drawCrystalCluster(645, 515, 2.35, { shards: 7 })}
  ${drawCrystalCluster(535, 525, 1.15, { shards: 5 })}
  ${drawCrystalCluster(755, 520, 1.25, { shards: 5 })}
  <!-- UN Engineers patching wet concrete -->
  ${drawPerson(410, 560, 1.45, { coat: C.unMid, head: "#C4A488", hat: "helmet" })}
  ${drawPerson(475, 568, 1.4, { coat: C.unMid, head: "#C4A488", hat: "helmet" })}
  <rect x="330" y="545" width="60" height="32" fill="${C.concrete}" stroke="${C.ink}" stroke-width="1.6"/>
  <!-- Clean ivory Geneva car behind + slate-coated observer taking notes -->
  <g transform="translate(1030,528)">
    <polygon points="-95,12 -72,-28 52,-28 96,12 96,34 -95,34" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="2"/>
    <rect x="-50" y="-22" width="84" height="22" fill="#465664"/>
    <circle cx="-55" cy="36" r="20" fill="#1A1F26"/><circle cx="55" cy="36" r="20" fill="#1A1F26"/>
  </g>
  ${drawPerson(895, 565, 1.55, { coat: "#3A4652", head: "#C7A78B", prop: "clipboard" })}
  <!-- Drifting Blueglass specks & rain lines -->
  <rect width="1280" height="720" fill="url(#rain-lines)"/>
  <g fill="${C.cBright}" opacity="0.65">
    ${[[490, 290], [560, 230], [720, 260], [790, 200], [670, 170], [840, 310]].map(([dx, dy]) => `<circle cx="${dx}" cy="${dy}" r="2.8"/>`).join("")}
  </g>
`),

    // Panel 2.4 — The Clean-Up Agreement
    "2.4": (panel) => wrapPanel(panel, `
  <!-- Left: rainy tent signing desk -->
  <rect x="0" y="0" width="700" height="720" fill="#2A302B"/>
  <polygon points="0,0 700,0 640,145 40,145" fill="#3B423B" stroke="${C.ink}" stroke-width="2"/>
  <rect x="440" y="145" width="200" height="205" fill="#4F585E"/>
  <polygon points="520,145 555,145 545,350 530,350" fill="${C.cBright}" opacity="0.72"/>
  <!-- Trestle signing table -->
  <rect x="64" y="458" width="580" height="32" fill="${C.wood}" stroke="${C.ink}" stroke-width="2.5"/>
  <rect x="92" y="490" width="16" height="150" fill="${C.woodDark}"/>
  <rect x="600" y="490" width="16" height="150" fill="${C.woodDark}"/>
  <!-- Three signatories + signed document -->
  ${drawPerson(165, 448, 1.32, { coat: C.unPlate, head: "#C4A488", hat: "helmet", seated: true })}
  ${drawPerson(295, 448, 1.3, { coat: "#3A3E44", head: "#C4A488", seated: true })}
  ${drawPerson(425, 448, 1.32, { coat: C.gecIvory, head: "#C4A488", seated: true })}
  <rect x="240" y="452" width="110" height="16" fill="${C.cream}" stroke="${C.ink}" stroke-width="1"/>
  <!-- Marsa Zarqa TEA GLASS holding pens -->
  ${drawTeaGlass(210, 442, 1.2, { pens: true })}
  <!-- Fourth EMPTY CHAIR (nobody from the camps) -->
  ${drawEmptyChair(552, 488, 1.35, { style: "folding", label: "CAMP" })}
  <!-- Right: gate rolling open, sealed furnaces & ivory tanks receiving wet blue UN bands -->
  <rect x="700" y="0" width="580" height="720" fill="url(#sky-rain)"/>
  <rect x="700" y="430" width="580" height="290" fill="#464E50"/>
  <!-- Sealed tall furnaces on low-loader -->
  <rect x="755" y="190" width="54" height="250" fill="#9AA4AD" stroke="${C.ink}" stroke-width="2"/>
  <rect x="825" y="190" width="54" height="250" fill="#9AA4AD" stroke="${C.ink}" stroke-width="2"/>
  <rect x="735" y="438" width="166" height="24" fill="#2A3238" stroke="${C.ink}" stroke-width="2"/>
  <!-- Ivory Geneva tank receiving wet pale-blue UN band -->
  ${drawTankGEC(1055, 515, 1.35, { flip: true, unBand: true, wiping: true })}
  <rect x="1028" y="476" width="58" height="10" fill="${C.unBlue}"/>
  ${drawPerson(995, 540, 1.2, { coat: C.unMid, head: "#C4A488", hat: "helmet" })}
  <rect x="700" y="0" width="580" height="720" fill="url(#rain-lines)"/>
  <line x1="700" y1="0" x2="700" y2="720" stroke="${C.brass}" stroke-width="4"/>
`),

    // Panel 3.1 — Outside Our Own Gate
    "3.1": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-dusk)"/>
  <!-- Massive concrete wall taking the sun & blocking view of Marsa Zarqa -->
  <polygon points="0,120 1280,175 1280,455 0,455" fill="url(#concrete-grad)" stroke="${C.ink}" stroke-width="3"/>
  <!-- Shutting steel gate -->
  <rect x="440" y="195" width="380" height="260" fill="#2A3238" stroke="${C.ink}" stroke-width="4"/>
  <line x1="630" y1="195" x2="630" y2="455" stroke="${C.ink}" stroke-width="6"/>
  <text x="630" y="232" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="14" fill="${C.amberLit}">GATE 04 · SEALED</text>
  <rect x="0" y="455" width="1280" height="265" fill="#6F5942"/>
  <!-- Families of Marsa Zarqa looking back at wall -->
  ${drawPerson(210, 565, 1.65, { coat: "#3E362E", head: "#9A7454", hat: "kufi" })}
  ${drawPerson(292, 575, 1.15, { coat: "#52463A", head: "#9A7454" })}
  ${drawPerson(385, 568, 1.48, { coat: C.unMid, head: "#C4A488", hat: "helmet" })}
  <!-- Compass held in foreground pointing straight at the wall -->
  <g transform="translate(640,565)">
    ${drawCompass(0, 0, 56, 0, { spinning: false })}
    <text x="0" y="84" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="12" fill="${C.cream}">POINTS TO THE WALL</text>
  </g>
  <!-- Evening camp inset: imam and priest sharing one warm lamp -->
  <g transform="translate(995,535)">
    <rect x="-185" y="-110" width="370" height="220" rx="4" fill="#181512" stroke="${C.brass}" stroke-width="2"/>
    <ellipse cx="0" cy="-12" rx="145" ry="95" fill="url(#glow-amber)" opacity="0.45"/>
    ${drawPerson(-68, 56, 1.35, { coat: "#2A3038", head: "#9E7858", hat: "turban" })}
    ${drawPerson(68, 56, 1.35, { coat: "#1B1E24", head: "#A68262", hat: "kufi" })}
    <circle cx="0" cy="4" r="10" fill="${C.amberLit}"/>
    <text x="0" y="-82" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cream}">CAMP EVENING · ONE LAMP</text>
  </g>
`),

    // Panel 3.2 — Blue Bands, White Tanks
    "3.2": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-dusk)"/>
  <polygon points="0,305 1280,265 1280,720 0,720" fill="url(#sand-grad)"/>
  <!-- Haul road -->
  <polygon points="0,460 1280,360 1280,455 0,600" fill="#7D684E" opacity="0.72"/>
  <!-- Heavy blue-grey UN tank + slim ivory GEC tanks WITH pale-blue UN turret bands -->
  ${drawTankUN(1080, 392, 0.95, { flip: true })}
  ${drawTankGEC(850, 412, 1.32, { flip: true, unBand: true, firing: true })}
  ${drawTankGEC(665, 442, 1.05, { flip: true, unBand: true })}
  <!-- Unnumbered covered cargo truck behind dust -->
  <g transform="translate(1155,342)">
    <rect x="-56" y="-26" width="112" height="44" rx="4" fill="#D5D0C4" stroke="${C.ink}" stroke-width="1.6"/>
    <circle cx="-32" cy="20" r="9" fill="#1D2228"/><circle cx="32" cy="20" r="9" fill="#1D2228"/>
  </g>
  <!-- Long razor-sharp hypergolic tracer shot -->
  <line x1="720" y1="382" x2="295" y2="542" stroke="${C.cWhite}" stroke-width="4"/>
  <line x1="720" y1="382" x2="295" y2="542" stroke="${C.amberLit}" stroke-width="12" opacity="0.32"/>
  <!-- Shocked ambush: burning NALF wedge car -->
  <circle cx="290" cy="542" r="88" fill="url(#glow-fire)" opacity="0.88"/>
  ${drawWedgeCarNALF(290, 558, 1.38, { smoke: true })}
  ${drawWedgeCarNALF(110, 610, 1.05, { smoke: true })}
`),

    // Panel 3.3 — The Night Trucks
    "3.3": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="#091018"/>
  <!-- Harbour sea & quay at back right -->
  <rect x="0" y="340" width="1280" height="120" fill="#101D2A"/>
  <polygon points="820,375 1170,375 1195,340 1120,310 860,310" fill="#232B34" stroke="${C.ink}" stroke-width="2"/>
  <rect x="910" y="250" width="24" height="62" fill="#3B434A"/>
  <!-- Floodlit row of Geneva furnaces with COLD SMOKELESS CHIMNEYS -->
  <g transform="translate(150,155)">
    ${[0, 110, 220, 330].map((fx) => `
      <rect x="${fx}" y="120" width="68" height="165" fill="#9AA3AC" stroke="${C.ink}" stroke-width="2"/>
      <rect x="${fx + 20}" y="0" width="28" height="120" fill="#707A82" stroke="${C.ink}" stroke-width="2"/>
      <ellipse cx="${fx + 34}" cy="-6" rx="18" ry="6" fill="none" stroke="${C.cBright}" stroke-opacity="0.28"/>
    `).join("")}
    <text x="195" y="-26" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="12" fill="${C.cEdge}">COLD · NO SMOKE</text>
  </g>
  <!-- Harvesters loading GLOWING CYAN CRYSTAL into covered trucks -->
  <rect x="0" y="440" width="1280" height="280" fill="#1B2128"/>
  <polygon points="100,485 1180,415 1180,468 100,565" fill="#2D353E"/>
  <ellipse cx="470" cy="495" rx="160" ry="62" fill="url(#glow-cyan)" opacity="0.65"/>
  ${[340, 560, 770, 960].map((tx, i) => `
    <g transform="translate(${tx},${488 - i * 16})">
      <rect x="-58" y="-38" width="116" height="52" rx="4" fill="#D5D0C4" stroke="${C.ink}" stroke-width="2"/>
      ${i === 1 ? `<rect x="-54" y="-34" width="44" height="44" fill="${C.cBright}" opacity="0.88"/>` : ""}
      <text x="0" y="-12" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="8" font-weight="600" fill="${C.ink}">ASH / 11t</text>
      <rect x="58" y="-22" width="28" height="36" fill="#5D6770"/>
      <circle cx="-32" cy="16" r="10" fill="#101318"/><circle cx="62" cy="16" r="10" fill="#101318"/>
    </g>
  `).join("")}
  <!-- Fisherman's compass swinging beside photographer's viewfinder -->
  <g transform="translate(1070,582)">
    <rect x="-126" y="-76" width="252" height="152" rx="4" fill="#0B0D10" fill-opacity="0.88" stroke="${C.cBright}" stroke-width="1.5"/>
    ${drawCompass(-54, 0, 44, -48, { spinning: true })}
    <text x="4" y="-18" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cBright}">WEIGHT: 11.0 t</text>
    <text x="4" y="4" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.vermilionLit}">ASH WEIGHS ~0</text>
    <text x="4" y="26" font-family="'IBM Plex Mono', monospace" font-size="10" fill="${C.cream}">DEST: GENEVA</text>
  </g>
`),

    // Panel 3.4 — The Front Page
    "3.4": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="#19212A"/>
  <!-- Background UN chamber tiers & shouting delegates -->
  <g fill="#222C36" stroke="#3B4652" stroke-width="1.5">
    <path d="M40,210 Q640,120 1240,210 L1240,680 L40,680 Z"/>
  </g>
  <rect x="64" y="410" width="1152" height="28" fill="${C.mahogany}" stroke="${C.brass}" stroke-width="2"/>
  ${[160, 290, 420, 560, 720, 860, 1100].map((cx) => drawPerson(cx, 405, 1.0, { coat: "#2C3640", head: "#C4A488", seated: true })).join("")}
  <!-- Geneva's EMPTY SEAT in the UN chamber -->
  ${drawEmptyChair(980, 438, 1.48, { style: "modern", label: "GENEVA" })}
  <!-- Spinning dominant front page: THE CAIRO LANTERN -->
  <ellipse cx="485" cy="305" rx="280" ry="220" fill="url(#glow-cyan)" opacity="0.22"/>
  ${drawNewspaper(485, 315, 440, 515, -5, "THE CAIRO LANTERN", "WHERE DOES IT GO?", { sub: "300 TRUCKLOADS → GENEVA", accent: C.vermilion, photo: "trucks" })}
  <!-- Second background copy spinning in motion -->
  ${drawNewspaper(210, 420, 190, 225, -22, "LONDON TIMES", "ASH LIE?", { accent: C.ink, photo: "trucks" })}
  <!-- Stamp overlay -->
  <rect x="815" y="135" width="320" height="44" fill="#0B0D10" fill-opacity="0.86" stroke="${C.vermilion}" stroke-width="2"/>
  <text x="975" y="163" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="24" letter-spacing="2" fill="${C.vermilionLit}">03 MAR 1952 · GENEVA EXPELLED</text>
`)
};
