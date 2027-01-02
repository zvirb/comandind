/**
 * Storyboard I SVG Scene Renderers — Acts IV & V (Panels 4.1 through 5.5, 15 panels).
 */
import {
    C, wrapPanel, drawEmptyChair, drawWhiteCoat, drawTeaGlass, drawCompass,
    drawCrystalCluster, drawTankUN, drawTankGEC, drawPowerTower,
    drawNewspaper, drawPerson, drawMedMap, drawWorldMap
} from "./storyboard-1-primitives.mjs";

export const SCENES_B = {
    // Panel 4.1 — Thrown Out
    "4.1": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-dawn)"/>
  <!-- Steep Cyrenaica crater rim with jagged cyan crystal shelves -->
  <polygon points="0,330 420,275 840,295 1280,255 1280,720 0,720" fill="#5D5142"/>
  <polygon points="0,420 510,360 960,395 1280,350 1280,720 0,720" fill="#463B30"/>
  <ellipse cx="420" cy="360" rx="220" ry="70" fill="url(#glow-cyan)" opacity="0.52"/>
  ${drawCrystalCluster(215, 395, 1.35, { shards: 6 })}
  ${drawCrystalCluster(885, 390, 1.15, { shards: 5 })}
  <!-- UNCC tank column below crater rim -->
  ${drawTankUN(245, 588, 1.12)}
  ${drawTankUN(455, 610, 1.05)}
  <!-- GEC narrow oscillating-turret tanks holding the rim & firing hypergolic rounds -->
  ${drawTankGEC(620, 342, 1.32, { flip: true, unBand: true, wiping: true })}
  ${drawPerson(650, 362, 1.02, { coat: "#3A4652", head: "#C7A78B" })}
  ${drawTankGEC(930, 336, 1.4, { flip: true, firing: true })}
  <!-- Lead prototype propellant cook-off blast -->
  <circle cx="1115" cy="305" r="115" fill="url(#glow-fire)" opacity="0.95"/>
  ${drawTankGEC(1110, 348, 1.15, { flip: true })}
  <!-- Hypergolic rounds slamming into UN column -->
  <line x1="815" y1="305" x2="495" y2="572" stroke="${C.cWhite}" stroke-width="4.5"/>
  <line x1="815" y1="305" x2="495" y2="572" stroke="${C.amberLit}" stroke-width="14" opacity="0.34"/>
  <circle cx="495" cy="572" r="44" fill="url(#glow-fire)" opacity="0.8"/>
`),

    // Panel 4.2 — One Day of Peace (THREE OCCUPIED CHAIRS — contrasts empty-chair motif!)
    "4.2": (panel) => wrapPanel(panel, `
  <!-- Top half: Stalemate Med-Suez theater map -->
  ${drawMedMap(0, 0, 1280, 345, { stipple: true, doubled: true })}
  <line x1="0" y1="345" x2="1280" y2="345" stroke="${C.brass}" stroke-width="4"/>
  <!-- Bottom left: White truce tent between the lines — THREE OCCUPIED CHAIRS -->
  <rect x="0" y="347" width="840" height="373" fill="#2A2E2B"/>
  <polygon points="30,360 810,360 760,460 80,460" fill="${C.gecIvory}" fill-opacity="0.22" stroke="${C.cream}" stroke-width="1.5"/>
  <ellipse cx="420" cy="480" rx="260" ry="130" fill="url(#glow-amber)" opacity="0.3"/>
  <!-- Round truce table with overlaid maps -->
  <ellipse cx="420" cy="565" rx="175" ry="52" fill="${C.wood}" stroke="${C.brass}" stroke-width="2.5"/>
  <rect x="348" y="544" width="144" height="36" fill="${C.newsprint}" stroke="${C.cBright}" stroke-width="1.8"/>
  <text x="420" y="566" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10" font-weight="600" fill="${C.ink}">BLUEGLASS × 2</text>
  <!-- All three chairs OCCUPIED (doctor, priest, young chemist) -->
  <g data-motif="three-chairs-occupied">
    <g transform="translate(245,548)"><rect x="-20" y="-22" width="40" height="44" rx="4" fill="#543B28" stroke="${C.ink}" stroke-width="1.6"/>${drawPerson(0, 10, 1.25, { coat: C.unMid, head: "#C4A488", seated: true })}</g>
    <g transform="translate(420,510)"><rect x="-20" y="-22" width="40" height="44" rx="4" fill="#543B28" stroke="${C.ink}" stroke-width="1.6"/>${drawPerson(0, 10, 1.25, { coat: "#1D2025", head: "#A47E5E", hat: "kufi", seated: true })}</g>
    <g transform="translate(595,548)"><rect x="-20" y="-22" width="40" height="44" rx="4" fill="#543B28" stroke="${C.ink}" stroke-width="1.6"/>${drawPerson(0, 10, 1.25, { coat: C.cream, head: "#C4A488", seated: true })}</g>
  </g>
  <rect x="24" y="366" width="290" height="24" fill="#0B0D10" fill-opacity="0.82" stroke="${C.cBright}" stroke-width="1.2"/>
  <text x="36" y="382" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cBright}">3 / 3 CHAIRS OCCUPIED · 02 DEC 1952</text>
  <!-- Bottom right inset: The Compass Changes Hands (Feb 1953) -->
  <rect x="840" y="347" width="440" height="373" fill="#181A1E"/>
  <line x1="840" y1="347" x2="840" y2="720" stroke="${C.brass}" stroke-width="4"/>
  <text x="1060" y="384" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="18" letter-spacing="1" fill="${C.amberLit}">THE COMPASS CHANGES HANDS</text>
  <text x="1060" y="404" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10.5" fill="${C.cream}">FEBRUARY 1953 · FRONT CAMP</text>
  ${drawCompass(1060, 520, 72, 16, { spinning: false })}
  <rect x="920" y="618" width="90" height="40" rx="4" fill="#9AA4AD" stroke="${C.ink}" stroke-width="1.5"/>
  <text x="965" y="642" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10" fill="${C.ink}">EMPTY TIN</text>
  <text x="1115" y="642" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10.5" fill="#A9B8C8">AGE 14</text>
`),

    // Panel 4.3 — Good Customers
    "4.3": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="#1E1A18"/>
  <!-- Left suite: UNCC Quartermaster -->
  <rect x="30" y="80" width="460" height="570" fill="#2A312C" stroke="${C.brass}" stroke-width="3"/>
  <text x="260" y="122" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="24" fill="${C.unBlue}">SUITE A · UNCC BUYER</text>
  <rect x="110" y="425" width="300" height="24" fill="${C.mahogany}" stroke="${C.ink}" stroke-width="2"/>
  ${drawPerson(220, 418, 1.4, { coat: C.unPlate, head: "#C4A488", hat: "helmet", seated: true })}
  <rect x="120" y="510" width="120" height="76" fill="${C.gecIvory}" stroke="${C.copper}" stroke-width="2"/>
  <text x="180" y="553" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10" fill="${C.ink}">CLEAN FUEL</text>
  <!-- Right suite: NALF Buyer -->
  <rect x="790" y="80" width="460" height="570" fill="#20252E" stroke="${C.nalfChrome}" stroke-width="3"/>
  <text x="1020" y="122" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="24" fill="${C.vermilionLit}">SUITE B · NALF BUYER</text>
  <rect x="870" y="425" width="300" height="24" fill="${C.mahogany}" stroke="${C.ink}" stroke-width="2"/>
  ${drawPerson(1040, 418, 1.4, { coat: "#3A3630", head: "#9A7454", hat: "kufi", seated: true })}
  <rect x="1040" y="510" width="120" height="76" fill="${C.gecIvory}" stroke="${C.copper}" stroke-width="2"/>
  <text x="1100" y="553" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10" fill="${C.ink}">CLEAN FUEL</text>
  <!-- Central Zurich hotel corridor: Salesman swapping lapel pin & young chemist -->
  <rect x="490" y="40" width="300" height="680" fill="#3B2E26" stroke="${C.brass}" stroke-width="3"/>
  <ellipse cx="640" cy="180" rx="140" ry="120" fill="url(#glow-amber)" opacity="0.34"/>
  ${drawPerson(610, 445, 1.85, { coat: "#2C333B", head: "#C7A78B" })}
  <!-- Two lapel pins highlighted -->
  <circle cx="585" cy="368" r="7" fill="${C.unBlue}" stroke="${C.cream}" stroke-width="1"/>
  <circle cx="635" cy="368" r="7" fill="${C.vermilion}" stroke="${C.cream}" stroke-width="1"/>
  <!-- Young chemist in white coat confronting him -->
  ${drawPerson(700, 560, 1.45, { coat: C.cream, head: "#C4A488" })}
  <!-- Order book stamp -->
  <rect x="528" y="592" width="224" height="58" fill="${C.newsprint}" stroke="${C.copper}" stroke-width="2"/>
  <text x="640" y="618" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="12" fill="${C.ink}">PRICE LIST · Q4 1952</text>
  <text x="640" y="637" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10" fill="${C.vermilion}">WAR PAYS BETTER</text>
`),

    // Panel 4.4 — Intercepted Manifest
    "4.4": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="#1C221E"/>
  <!-- Olive steel teletype machine top edge -->
  <rect x="190" y="20" width="900" height="106" rx="8" fill="${C.unMid}" stroke="${C.brass}" stroke-width="2.5"/>
  <rect x="260" y="48" width="760" height="22" fill="#0B0D10"/>
  <!-- Spilling yellow pin-fed teletype paper -->
  <polygon points="280,68 1000,68 1045,675 235,675" fill="#E4CF88" stroke="${C.ink}" stroke-width="2"/>
  <!-- Pin-feed sprocket holes -->
  ${Array.from({ length: 14 }, (_, i) => {
      const y = 95 + i * 41;
      const dx = i * 3;
      return `<circle cx="${296 - dx}" cy="${y}" r="5" fill="#1C221E"/><circle cx="${984 + dx}" cy="${y}" r="5" fill="#1C221E"/>`;
  }).join("")}
  <!-- RESTRICTED red rubber stamp -->
  <g transform="translate(815,152) rotate(12)">
    <rect x="-126" y="-26" width="252" height="52" fill="none" stroke="${C.vermilion}" stroke-width="4"/>
    <text x="0" y="10" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="30" letter-spacing="2" fill="${C.vermilion}">RESTRICTED</text>
  </g>
  <!-- Intercepted tonnage table -->
  <g font-family="'IBM Plex Mono', monospace" fill="${C.ink}">
    <text x="340" y="176" font-weight="600" font-size="18">ENERGY ALLOCATION · AUG 1953</text>
    <line x1="340" y1="194" x2="940" y2="194" stroke="${C.ink}" stroke-width="2"/>
    <text x="350" y="250" font-size="20">UNCC (FUEL CAT.)</text>
    <rect x="610" y="232" width="120" height="22" fill="${C.unBlue}"/>
    <text x="860" y="250" font-size="20" text-anchor="end">112 t</text>
    <text x="350" y="318" font-size="20">NALF (FUEL CAT.)</text>
    <rect x="610" y="300" width="90" height="22" fill="${C.vermilion}"/>
    <text x="860" y="318" font-size="20" text-anchor="end">86 t</text>
    <text x="350" y="425" font-weight="700" font-size="26">GEC (GENEVA)</text>
    <rect x="590" y="398" width="220" height="36" fill="${C.cCore}"/>
    <text x="908" y="426" font-weight="700" font-size="38" text-anchor="end" fill="${C.ink}">400 t</text>
    <!-- Red grease-pencil double circle around 400 t -->
    <ellipse cx="860" cy="414" rx="84" ry="44" fill="none" stroke="${C.vermilion}" stroke-width="5"/>
    <ellipse cx="856" cy="418" rx="92" ry="50" fill="none" stroke="${C.vermilion}" stroke-width="3" opacity="0.8"/>
    <text x="350" y="540" font-size="17" fill="#5A4A28">NOTE: EXCEEDS BOTH ARMIES COMBINED.</text>
    <text x="350" y="575" font-size="17" fill="#5A4A28">QUERY: WHAT ARE THEY BUILDING?</text>
  </g>
  <!-- Half-empty brass mug on desk corner -->
  <circle cx="1135" cy="540" r="68" fill="#0B0D10" opacity="0.5"/>
  <circle cx="1135" cy="534" r="56" fill="${C.brass}" stroke="${C.ink}" stroke-width="2.5"/>
  <circle cx="1135" cy="534" r="42" fill="#2A1C12"/>
`),

    // Panel 4.5 — The Exact Weapon
    "4.5": (panel) => wrapPanel(panel, `
  <!-- Left: Splinter Missile launch & flowering precision darts -->
  <rect x="0" y="0" width="760" height="720" fill="url(#sky-dawn)"/>
  <polygon points="0,470 760,470 760,720 0,720" fill="#7D6B52"/>
  <!-- Tall white Splinter Missile splitting nosecone into steel darts -->
  <g transform="translate(215,180)">
    <polygon points="0,-130 -16,-60 16,-60" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="2"/>
    <rect x="-14" y="-60" width="28" height="115" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="2"/>
    <polygon points="-24,55 24,55 12,125 -12,125" fill="${C.cWhite}" opacity="0.9"/>
    <circle cx="0" cy="-95" r="42" fill="url(#glow-cyan)" opacity="0.65"/>
  </g>
  <!-- Precision dart trajectories to separate military targets -->
  <g stroke="${C.cWhite}" stroke-width="2" stroke-dasharray="10 6" opacity="0.9">
    ${[120, 260, 410, 560, 660].map((tx) => `<line x1="215" y1="110" x2="${tx}" y2="${525 + (tx % 3) * 18}"/>`).join("")}
  </g>
  <!-- Untouched middle building between damaged ones -->
  <rect x="330" y="455" width="90" height="80" fill="${C.newsprint}" stroke="${C.ink}" stroke-width="2"/>
  <rect x="360" y="490" width="30" height="45" fill="#4B3E2E"/>
  ${drawTankUN(140, 540, 0.85)}
  ${drawTankUN(560, 550, 0.85)}
  <!-- Right: Three days later — crystal choked street tap & empty bucket -->
  <rect x="760" y="0" width="520" height="720" fill="#232B33"/>
  <line x1="760" y1="0" x2="760" y2="720" stroke="${C.copper}" stroke-width="4"/>
  <text x="1020" y="48" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="12" fill="${C.cBright}">THREE DAYS LATER</text>
  <rect x="760" y="510" width="520" height="210" fill="#464E54"/>
  <!-- Street pipe & tap choked with cyan crystal -->
  <rect x="935" y="340" width="28" height="175" fill="#66707A" stroke="${C.ink}" stroke-width="2"/>
  <rect x="905" y="365" width="76" height="22" fill="#66707A" stroke="${C.ink}" stroke-width="2"/>
  <ellipse cx="920" cy="480" rx="140" ry="70" fill="url(#glow-cyan)" opacity="0.62"/>
  ${drawCrystalCluster(920, 515, 1.3, { shards: 6 })}
  ${drawCrystalCluster(910, 412, 0.55, { shards: 4 })}
  <!-- Woman holding empty bucket -->
  ${drawPerson(1110, 578, 1.65, { coat: "#4A3E36", head: "#9A7454" })}
  <polygon points="1032,535 1068,535 1062,576 1038,576" fill="#78828C" stroke="${C.ink}" stroke-width="1.8"/>
`),

    // Panel 4.5b — Whose Wind?
    "4.5b": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-dusk)"/>
  <polygon points="0,330 420,285 680,350 980,300 1280,340 1280,720 0,720" fill="#6F563D"/>
  <!-- Patchwork surplus NALF gas rocket raised above quarry wall -->
  <g transform="translate(320,375)">
    <rect x="-26" y="-210" width="52" height="70" fill="${C.unPlate}" stroke="${C.ink}" stroke-width="2"/>
    <rect x="-26" y="-140" width="52" height="70" fill="${C.vermilion}" stroke="${C.ink}" stroke-width="2"/>
    <rect x="-26" y="-70" width="52" height="70" fill="${C.concrete}" stroke="${C.ink}" stroke-width="2"/>
    <polygon points="-26,-210 0,-275 26,-210" fill="${C.cBright}" stroke="${C.ink}" stroke-width="2"/>
    <line x1="-110" y1="0" x2="-26" y2="-130" stroke="${C.ink}" stroke-width="3"/>
    <line x1="110" y1="0" x2="26" y2="-130" stroke="${C.ink}" stroke-width="3"/>
  </g>
  <!-- 16-year-old reading wind cloth strip + priest closing book -->
  ${drawPerson(495, 515, 1.35, { coat: "#3A3632", head: "#9A7454" })}
  <line x1="515" y1="450" x2="515" y2="330" stroke="${C.ink}" stroke-width="3"/>
  <path d="M515,332 Q555,342 588,334 Q555,355 515,348 Z" fill="${C.cream}"/>
  ${drawPerson(160, 520, 1.45, { coat: "#1D2025", head: "#A68262", hat: "kufi" })}
  <!-- Right dusk inset: wind reverses, blue mist drifting over village washing line -->
  <rect x="735" y="100" width="510" height="515" fill="#1C242E" stroke="${C.vermilion}" stroke-width="3"/>
  <ellipse cx="990" cy="365" rx="235" ry="120" fill="${C.cBright}" opacity="0.28"/>
  <path d="M1245,270 Q1050,335 760,315" fill="none" stroke="${C.cWhite}" stroke-width="4" stroke-dasharray="14 8"/>
  <line x1="785" y1="470" x2="1195" y2="470" stroke="${C.cream}" stroke-width="2"/>
  ${[830, 910, 990, 1080].map((lx) => `<polygon points="${lx},472 ${lx + 46},472 ${lx + 52},535 ${lx - 4},535" fill="${C.cEdge}" fill-opacity="0.7" stroke="${C.cOzone}" stroke-width="1.2"/>`).join("")}
  <text x="990" y="138" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="12" fill="${C.cBright}">DUSK · WIND REVERSAL</text>
`),

    // Panel 4.5c — One Day's Warning
    "4.5c": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-salt)"/>
  <!-- Silver four-propeller UN bomber crossing cloudless sky, one engine smoking -->
  <g transform="translate(590,175)">
    <ellipse cx="-120" cy="14" rx="180" ry="22" fill="#464E54" opacity="0.45"/>
    <ellipse cx="0" cy="0" rx="125" ry="16" fill="#C4CED6" stroke="${C.ink}" stroke-width="1.8"/>
    <polygon points="-24,-4 -155,-58 -135,-64 16,-4" fill="#A9B6C2" stroke="${C.ink}" stroke-width="1.5"/>
    <polygon points="-24,4 -155,58 -135,64 16,4" fill="#A9B6C2" stroke="${C.ink}" stroke-width="1.5"/>
    ${[-80, -35].map((wx) => `<rect x="${wx}" y="-38" width="22" height="10" fill="#525C66"/><rect x="${wx}" y="28" width="22" height="10" fill="#525C66"/>`).join("")}
    <polygon points="-112,0 -138,-32 -122,-32 -98,0" fill="#A9B6C2" stroke="${C.ink}" stroke-width="1.2"/>
  </g>
  <!-- Fluttering three-language leaflets -->
  <g fill="${C.cream}" stroke="${C.ink}" stroke-width="0.6">
    ${[[310, 290, 18], [430, 325, -24], [520, 275, 12], [680, 310, -15], [790, 285, 22], [385, 390, -10], [600, 370, 28]].map(([lx, ly, r]) => `<rect x="${lx}" y="${ly}" width="18" height="12" transform="rotate(${r} ${lx} ${ly})"/>`).join("")}
  </g>
  <!-- Salt flat melted into wide glassy grey sheet -->
  <rect x="0" y="425" width="1280" height="295" fill="#B8C2CA"/>
  <ellipse cx="585" cy="545" rx="330" ry="76" fill="#6F7A84" stroke="${C.cEdge}" stroke-width="3"/>
  <ellipse cx="585" cy="545" rx="220" ry="44" fill="#8D99A4" opacity="0.65"/>
  <!-- Departing herders with handcart -->
  ${drawPerson(160, 560, 1.35, { coat: "#4A4036", head: "#9A7454", hat: "kufi" })}
  ${drawPerson(220, 568, 1.05, { coat: "#5C4E40", head: "#9A7454" })}
  <!-- UN bunker inset with SHAKING Marsa Zarqa TEA GLASS -->
  <g transform="translate(1075,550)">
    <rect x="-150" y="-110" width="300" height="220" rx="4" fill="${C.unDark}" stroke="${C.brass}" stroke-width="2.5"/>
    <text x="0" y="-76" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.amberLit}">UN BUNKER · SHOCKWAVE</text>
    <rect x="-125" y="45" width="250" height="18" fill="${C.wood}"/>
    ${drawTeaGlass(0, 12, 1.85, { shaking: true })}
  </g>
`),

    // Panel 4.6 — Geneva's Power Towers
    "4.6": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-alpine)"/>
  <!-- Moonlit Swiss Alpine peaks -->
  <polygon points="0,480 210,235 420,415 650,185 880,390 1120,210 1280,350 1280,720 0,720" fill="#2A3A4A" stroke="#6E8296" stroke-width="1.5"/>
  <polygon points="0,555 1280,480 1280,720 0,720" fill="#182430"/>
  <!-- Lit valley windows far below -->
  <g fill="${C.amberLit}" opacity="0.85">
    ${Array.from({ length: 28 }, (_, i) => `<rect x="${120 + i * 38}" y="${585 + (i % 4) * 16}" width="10" height="6"/>`).join("")}
  </g>
  <!-- Soaring tapered Crystal Power Towers marching south toward Station One -->
  <path d="M210,260 Q450,240 650,205 T1035,175" fill="none" stroke="${C.cBright}" stroke-width="2.5" opacity="0.8"/>
  ${drawPowerTower(210, 480, 0.92)}
  ${drawPowerTower(430, 468, 1.08)}
  ${drawPowerTower(660, 470, 1.48, { cutaway: true })}
  ${drawPowerTower(905, 445, 0.85)}
  ${drawPowerTower(1045, 430, 0.65)}
  <!-- Chained coal plant with PROPERTY OF GENEVA sign -->
  <g transform="translate(150,595)">
    <rect x="-110" y="-65" width="220" height="80" fill="#2A2826" stroke="${C.ink}" stroke-width="2"/>
    <rect x="-80" y="-120" width="24" height="58" fill="#3B3834"/>
    <rect x="-40" y="-120" width="24" height="58" fill="#3B3834"/>
    <rect x="-88" y="-36" width="176" height="28" fill="${C.gecIvory}" stroke="${C.ink}" stroke-width="1.5"/>
    <text x="0" y="-18" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="14" fill="${C.ink}">PROPERTY OF GENEVA</text>
  </g>
  <!-- Small boardroom vignette with EMPTY CHAIR beside shareholder -->
  <g transform="translate(1075,585)">
    <rect x="-165" y="-95" width="330" height="190" rx="4" fill="${C.gecDark}" fill-opacity="0.92" stroke="${C.copper}" stroke-width="2"/>
    <text x="0" y="-66" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10.5" fill="${C.cBright}">GENEVA BOARD · YEAR ONE FREE</text>
    ${drawPerson(-65, 58, 1.15, { coat: "#2E363E", head: "#C4A488", seated: true })}
    ${drawEmptyChair(65, 34, 1.18, { style: "modern" })}
  </g>
`),

    // Panel 4.7 — The First Bill
    "4.7": (panel) => wrapPanel(panel, `
  <!-- Left: Marble European switchboard interior -->
  <rect x="0" y="0" width="660" height="720" fill="#1C232A"/>
  <rect x="36" y="70" width="590" height="540" fill="#3E444C" stroke="${C.copper}" stroke-width="3"/>
  <rect x="36" y="70" width="590" height="540" fill="url(#hatch)"/>
  <!-- Brass switch handles -->
  ${[120, 235, 350, 465].map((hx, i) => `
    <rect x="${hx}" y="195" width="64" height="120" rx="3" fill="#1B2229" stroke="${C.brass}" stroke-width="2"/>
    <line x1="${hx + 32}" y1="${i === 2 ? 295 : 220}" x2="${hx + 32}" y2="255" stroke="${C.brass}" stroke-width="9"/>
    <circle cx="${hx + 32}" cy="${i === 2 ? 295 : 220}" r="11" fill="${i === 2 ? C.vermilion : C.amberLit}"/>
    <text x="${hx + 32}" y="335" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="9.5" fill="${C.cream}">${["NORTH", "PORT", "HOSPITALS", "EAST"][i]}</text>
  `).join("")}
  <!-- Child's pinned thank-you card -->
  <g transform="translate(185,465) rotate(-5)">
    <rect x="-86" y="-56" width="172" height="112" fill="#F5F0DF" stroke="${C.ink}" stroke-width="1.5"/>
    <circle cx="-48" cy="-4" r="14" fill="${C.amberLit}"/>
    <text x="16" y="-6" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="${C.ink}">Thank you</text>
    <text x="16" y="14" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="${C.ink}">for the light</text>
  </g>
  ${drawPerson(495, 580, 1.85, { coat: "#283038", head: "#C4A488" })}
  <!-- Right: Unpaid capital darkening across the river -->
  <rect x="660" y="0" width="620" height="720" fill="#0B111A"/>
  <rect x="660" y="450" width="620" height="80" fill="#132230"/>
  <!-- Unpaid dark city (candles in hospital) -->
  <g fill="#161A20" stroke="#303842" stroke-width="1.2">
    <rect x="690" y="295" width="90" height="155"/><rect x="790" y="245" width="105" height="205"/>
    <rect x="905" y="330" width="80" height="120"/>
  </g>
  <circle cx="842" cy="312" r="4" fill="${C.amberLit}"/>
  <text x="842" y="218" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.vermilionLit}">UNPAID · OFF</text>
  <!-- Across river: Paid capital glowing warm -->
  <g fill="#222C36" stroke="${C.brass}" stroke-width="1.2">
    <rect x="1030" y="275" width="85" height="175"/><rect x="1125" y="235" width="120" height="215"/>
  </g>
  <g fill="${C.amberLit}">
    ${[1048, 1078, 1145, 1180, 1210].map((wx) => `<rect x="${wx}" y="305" width="12" height="18"/><rect x="${wx}" y="345" width="12" height="18"/><rect x="${wx}" y="385" width="12" height="18"/>`).join("")}
  </g>
  <text x="1140" y="218" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.amberLit}">PAID · ON</text>
  <line x1="660" y1="0" x2="660" y2="720" stroke="${C.copper}" stroke-width="4"/>
`),

    // Panel 4.8 — Ultimatum Across Three Channels (EMPTY CHAIR + TEA GLASS + COMPASS)
    "4.8": (panel) => wrapPanel(panel, `
  <!-- Left triptych: UNCC Steel Bunker (inverted tea glass + railway gun bulbs) -->
  <rect x="0" y="0" width="426" height="720" fill="${C.unDark}"/>
  <text x="213" y="84" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="24" fill="${C.amberLit}">UNCC BUNKER</text>
  <circle cx="213" cy="148" r="38" fill="#121614" stroke="${C.brass}" stroke-width="3"/>
  <text x="213" y="155" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="18" fill="${C.cream}">04:00</text>
  ${[118, 178, 248, 308].map((bx) => `<circle cx="${bx}" cy="245" r="12" fill="${C.amberLit}" stroke="${C.ink}" stroke-width="2"/>`).join("")}
  <text x="213" y="280" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10.5" fill="#B7B8AA">RAILWAY GUNS ARMED</text>
  <rect x="30" y="470" width="366" height="30" fill="${C.wood}" stroke="${C.ink}" stroke-width="2"/>
  ${drawPerson(165, 462, 1.5, { coat: C.unPlate, head: "#C4A488", hat: "helmet", seated: true })}
  ${drawTeaGlass(305, 452, 1.4, { inverted: true })}

  <!-- Centre triptych: NALF trailer + 18-year-old saboteur in Alpine snow -->
  <rect x="427" y="0" width="426" height="720" fill="${C.nalfMid}"/>
  <text x="640" y="84" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="24" fill="${C.vermilionLit}">NALF MOBILE HQ</text>
  <circle cx="640" cy="148" r="38" fill="#12161B" stroke="${C.nalfChrome}" stroke-width="3"/>
  <text x="640" y="155" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="18" fill="${C.silver}">04:00</text>
  <!-- Snowy slope window with saboteur & compass -->
  <rect x="462" y="218" width="356" height="240" fill="#2A3846" stroke="${C.nalfChrome}" stroke-width="2"/>
  <polygon points="462,458 630,365 818,458" fill="${C.snow}"/>
  ${drawPerson(640, 415, 1.28, { coat: "#1D2228", head: "#9A7454", hat: "hood" })}
  ${drawCompass(640, 540, 46, 0, { spinning: false })}
  <text x="640" y="610" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10.5" fill="${C.silver}">COOLING STATIONS · AGE 18</text>

  <!-- Right triptych: GEC control gallery + EMPTY CHAIR before warning printer -->
  <rect x="854" y="0" width="426" height="720" fill="${C.gecDark}"/>
  <text x="1067" y="84" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="24" fill="${C.cBright}">GEC GALLERY</text>
  <circle cx="1067" cy="148" r="38" fill="#121820" stroke="${C.copper}" stroke-width="3"/>
  <text x="1067" y="155" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="18" fill="${C.cWhite}">04:00</text>
  <!-- Computer bank + warning printer -->
  <rect x="890" y="220" width="354" height="145" fill="#27313B" stroke="${C.copper}" stroke-width="2"/>
  ${Array.from({ length: 14 }, (_, i) => `<circle cx="${920 + (i % 7) * 48}" cy="${262 + Math.floor(i / 7) * 52}" r="8" fill="${i % 2 === 0 ? C.cBright : C.vermilion}"/>`).join("")}
  <rect x="970" y="388" width="194" height="46" fill="${C.newsprint}" stroke="${C.vermilion}" stroke-width="2"/>
  <text x="1067" y="416" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10.5" font-weight="600" fill="${C.vermilion}">WAIT — OVER LIMIT</text>
  ${drawEmptyChair(1067, 565, 1.48, { style: "modern", label: "WARN" })}
  <!-- Triptych dividers -->
  <line x1="426" y1="0" x2="426" y2="720" stroke="${C.brass}" stroke-width="4"/>
  <line x1="854" y1="0" x2="854" y2="720" stroke="${C.brass}" stroke-width="4"/>
`),

    // Panel 5.1 — The Night Europe Lit Up
    "5.1": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-alpine)"/>
  <!-- Radiant cyan horizon from 12 Alpine towers -->
  <ellipse cx="640" cy="400" rx="680" ry="260" fill="url(#glow-cyan)" opacity="0.62"/>
  <!-- Snowfield mountain chain lit brighter than day -->
  <polygon points="0,420 180,260 390,375 640,210 920,360 1130,245 1280,380 1280,720 0,720" fill="#465D74"/>
  <polygon points="0,505 1280,475 1280,720 0,720" fill="#9FB6CA" opacity="0.48"/>
  <!-- Twelve glowing towers across the valleys -->
  ${Array.from({ length: 12 }, (_, i) => {
      const tx = 68 + i * 104;
      const ty = 468 + (i % 3) * 28;
      const sc = 0.42 + (i % 2) * 0.14;
      return drawPowerTower(tx, ty, sc, { lit: true });
  }).join("")}
  <!-- Foreground printer tape: RING LOAD ABOVE LIMIT -->
  <g transform="translate(640,596) rotate(-2)">
    <rect x="-560" y="-34" width="1120" height="68" fill="${C.newsprint}" stroke="${C.vermilion}" stroke-width="3"/>
    <text x="0" y="-4" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="700" font-size="18" letter-spacing="2.2" fill="${C.vermilion}">RING LOAD ABOVE LIMIT · RING LOAD ABOVE LIMIT</text>
    <text x="0" y="22" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="12" fill="${C.ink}">04:00:12 UTC · ALL 12 TOWERS ON LINE · STOP ADVISED</text>
  </g>
`),

    // Panel 5.2 — Each Sets Off the Next
    "5.2": (panel) => wrapPanel(panel, `
  <!-- Left cross-cut: 18-year-old saboteur in Alpine snow pushing plunger -->
  <rect x="0" y="0" width="460" height="720" fill="#182738"/>
  <polygon points="0,470 460,360 460,720 0,720" fill="${C.snow}"/>
  <circle cx="150" cy="300" r="110" fill="url(#glow-fire)" opacity="0.9"/>
  <rect x="95" y="340" width="42" height="58" fill="#2A323A"/>
  <rect x="155" y="340" width="42" height="58" fill="#2A323A"/>
  ${drawPerson(320, 560, 1.55, { coat: "#1D2228", head: "#9A7454", hat: "hood" })}
  <!-- Detonator box -->
  <rect x="255" y="545" width="38" height="32" fill="${C.wood}" stroke="${C.ink}" stroke-width="2"/>
  <line x1="274" y1="545" x2="274" y2="516" stroke="${C.brass}" stroke-width="5"/>
  ${drawCompass(392, 118, 42, 74, { spinning: true })}

  <!-- Right cross-cut: Station One dome opening & railway-gun shells hitting core -->
  <rect x="460" y="0" width="820" height="720" fill="url(#sky-night)"/>
  <ellipse cx="880" cy="410" rx="340" ry="220" fill="url(#glow-cyan)" opacity="0.88"/>
  <polygon points="460,545 1280,545 1280,720 460,720" fill="#3D464E"/>
  ${drawPowerTower(880, 575, 2.0, { lit: true, domeOpen: true, cutaway: true })}
  <!-- Descending UNCC stratospheric railway-gun shells -->
  <g stroke-linecap="round">
    <line x1="650" y1="0" x2="870" y2="275" stroke="${C.amberLit}" stroke-width="18" opacity="0.48"/>
    <line x1="650" y1="0" x2="870" y2="275" stroke="${C.cWhite}" stroke-width="5"/>
    <line x1="1120" y1="0" x2="892" y2="275" stroke="${C.amberLit}" stroke-width="18" opacity="0.48"/>
    <line x1="1120" y1="0" x2="892" y2="275" stroke="${C.cWhite}" stroke-width="5"/>
  </g>
  <circle cx="880" cy="280" r="95" fill="url(#glow-cyan)"/>
  <circle cx="880" cy="280" r="32" fill="${C.cWhite}"/>
  <line x1="460" y1="0" x2="460" y2="720" stroke="${C.brass}" stroke-width="4"/>
`),

    // Panel 5.3 — The Shattered Core (Silent Beat)
    "5.3": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="url(#sky-orbit)"/>
  <!-- Stars -->
  <g fill="#E0F7FF" opacity="0.65">
    ${[[140, 80], [260, 140], [420, 60], [880, 95], [1080, 130], [1160, 64]].map(([sx, sy]) => `<circle cx="${sx}" cy="${sy}" r="1.4"/>`).join("")}
  </g>
  <!-- Curved Mediterranean planetary horizon -->
  <ellipse cx="640" cy="1080" rx="1128" ry="626" fill="none" stroke="${C.cBright}" stroke-width="18" opacity="0.22"/>
  <ellipse cx="640" cy="1080" rx="1120" ry="620" fill="#18324B" stroke="${C.cBright}" stroke-width="4"/>
  <ellipse cx="640" cy="1080" rx="1080" ry="590" fill="#2A3E36" opacity="0.32"/>
  <!-- Soft stratospheric cloud bands -->
  <path d="M120,540 Q380,498 620,520" fill="none" stroke="#C4E8FF" stroke-opacity="0.22" stroke-width="10"/>
  <path d="M740,515 Q960,502 1190,548" fill="none" stroke="#C4E8FF" stroke-opacity="0.18" stroke-width="8"/>
  <!-- Colossal silent cyan-white anvil column -->
  <ellipse cx="640" cy="485" rx="220" ry="65" fill="url(#glow-cyan)" opacity="0.88"/>
  <polygon points="575,495 612,188 668,188 705,495" fill="${C.cWhite}" opacity="0.92"/>
  <ellipse cx="640" cy="188" rx="340" ry="62" fill="url(#glow-cyan)" opacity="0.95"/>
  <ellipse cx="640" cy="188" rx="230" ry="30" fill="${C.cWhite}" opacity="0.82"/>
  <!-- High-altitude jet-stream ribbons dragging northeast -->
  <path d="M720,175 Q940,145 1260,120" fill="none" stroke="${C.cBright}" stroke-width="18" opacity="0.38"/>
  <path d="M560,185 Q340,210 20,240" fill="none" stroke="${C.cCore}" stroke-width="12" opacity="0.28"/>
`, { showStamp: true }),

    // Panel 5.4 — Three Front Pages + Vault 1956-B + White Coat + Basel Brick
    "5.4": (panel) => wrapPanel(panel, `
  <rect width="1280" height="720" fill="#131B24"/>
  <ellipse cx="640" cy="185" rx="580" ry="180" fill="url(#glow-cyan)" opacity="0.22"/>
  <!-- Three newspapers each blaming another side -->
  ${drawNewspaper(235, 225, 275, 325, -7, "LONDON HERALD", "SABOTEURS!", { sub: "COOLING DESTROYED", accent: C.vermilion, photo: "sky" })}
  ${drawNewspaper(640, 205, 275, 325, 0, "THE CAIRO LANTERN", "GENEVA'S GREED", { sub: "PAST LIMIT", accent: C.cDeep, photo: "sky" })}
  ${drawNewspaper(1045, 225, 275, 325, 7, "TRIBUNE DE GENEVE", "UN GUNS DID THIS", { sub: "STATION ONE HIT", accent: C.amber, photo: "sky" })}
  <!-- Lower left: Brass vault stamped 1956-B -->
  <g transform="translate(260,550)">
    <rect x="-130" y="-80" width="260" height="160" rx="6" fill="#32383F" stroke="${C.brass}" stroke-width="4"/>
    <circle cx="-48" cy="0" r="34" fill="${C.brass}" stroke="${C.ink}" stroke-width="2.5"/>
    <text x="52" y="8" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="700" font-size="22" fill="${C.cream}">1956-B</text>
  </g>
  <!-- Centre: Chair draped with her WHITE COAT -->
  <g transform="translate(640,565)">
    ${drawEmptyChair(0, 0, 1.32, { style: "modern", highlight: false, tagMotif: false })}
    ${drawWhiteCoat(0, -28, 1.05, { draped: true, burnedSleeve: true })}
  </g>
  <!-- Right: Basel cellar loose brick concealing powder tin + truce maps -->
  <g transform="translate(1015,550)">
    <rect x="-165" y="-80" width="330" height="160" fill="#463732" stroke="${C.ink}" stroke-width="3"/>
    ${Array.from({ length: 12 }, (_, i) => `<rect x="${-155 + (i % 4) * 79}" y="${-72 + Math.floor(i / 4) * 48}" width="72" height="40" fill="${i === 5 ? "#1A1614" : "#6D4F44"}" stroke="${C.ink}" stroke-width="1.5"/>`).join("")}
    <rect x="-68" y="-16" width="52" height="26" rx="3" fill="${C.cEdge}" stroke="${C.ink}" stroke-width="1.5"/>
    <text x="0" y="68" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="11" fill="${C.cream}">BASEL · LOOSE BRICK TIN</text>
  </g>
`),

    // Panel 5.5 — Jet Stream (1956-2049 -> 2050)
    "5.5": (panel) => wrapPanel(panel, `
  ${drawWorldMap(0, 0, 1280, 720, { bloom: "2049" })}
  <!-- Time-lapse progress bar -->
  <g transform="translate(46,38)">
    <rect width="460" height="36" fill="#0B0D10" fill-opacity="0.88" stroke="${C.cBright}" stroke-width="1.5"/>
    <text x="16" y="23" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="13" fill="${C.cWhite}">1956 → 1965 → 1982 → 2010 → 2049</text>
  </g>
  <!-- Round inset: Basel loose brick with cracked plaster & white coat echo -->
  <g transform="translate(195,515)">
    <circle r="92" fill="#3D2E28" stroke="${C.brass}" stroke-width="4"/>
    <rect x="-46" y="-22" width="92" height="44" fill="#6D4F44" stroke="${C.ink}" stroke-width="2"/>
    <path d="M-70,-35 L-38,-12 L-58,28" fill="none" stroke="${C.cream}" stroke-width="2" opacity="0.6"/>
    ${drawWhiteCoat(34, 18, 0.52, { draped: true, burnedSleeve: true })}
    <text x="0" y="66" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10" fill="${C.cream}">BASEL BRICK</text>
  </g>
  <!-- Bold serif 2050 title stamp -->
  <g transform="translate(1065,590)">
    <rect x="-155" y="-68" width="310" height="122" fill="#0B0D10" fill-opacity="0.92" stroke="${C.cream}" stroke-width="2"/>
    <text x="0" y="18" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="82" letter-spacing="8" fill="${C.cream}">2050</text>
  </g>
`)
};
