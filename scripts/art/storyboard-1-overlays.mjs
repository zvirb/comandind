/**
 * Lightweight animated vector theater-map and newsreel overlay layers (1280x720 SVG).
 * Strictly DS01-DS04 + GT09 cyan-blue Cherenkovite palette — zero green crystal hexes.
 */

const styleReduced = `<style>
  @media (prefers-reduced-motion: reduce) {
    .anim-dash, .anim-pulse, .anim-spin, .anim-blink, .anim-sweep { animation: none !important; }
  }
  .anim-dash { stroke-dasharray: 12 8; animation: dashFlow 8s linear infinite; }
  .anim-dash-slow { stroke-dasharray: 18 10; animation: dashFlow 14s linear infinite; }
  .anim-pulse { animation: pulseRing 3.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .anim-spin { animation: slowSpin 18s linear infinite; transform-box: fill-box; transform-origin: center; }
  .anim-blink { animation: lampBlink 2.2s steps(2, end) infinite; }
  .anim-sweep { animation: radarSweep 6s linear infinite; transform-origin: 640px 360px; }
  @keyframes dashFlow { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -120; } }
  @keyframes pulseRing { 0%, 100% { opacity: 0.42; transform: scale(0.96); } 50% { opacity: 0.92; transform: scale(1.06); } }
  @keyframes slowSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  @keyframes lampBlink { 0%, 49% { opacity: 0.9; } 50%, 100% { opacity: 0.25; } }
  @keyframes radarSweep { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
</style>`;

const wrapOverlay = (id, label, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720" data-overlay="${id}" role="img" aria-label="${label}">
${styleReduced}
${body}
</svg>\n`;

export function buildOverlays() {
    return {
        "overlay-newsreel-frame.svg": wrapOverlay(
            "newsreel-frame",
            "1950s archival newsreel sprocket frame and optical reticle",
            `  <g opacity="0.58">
    <rect x="0" y="0" width="1280" height="720" fill="none" stroke="#0B0D10" stroke-width="24"/>
    <rect x="18" y="18" width="1244" height="684" fill="none" stroke="#C59B38" stroke-width="1.5" stroke-opacity="0.55"/>
    <!-- Left & right film sprocket ticks -->
    <g fill="#151916" stroke="#84897B" stroke-width="0.7" opacity="0.6">
      ${Array.from({ length: 12 }, (_, i) => {
          const y = 34 + i * 56;
          return `<rect x="4" y="${y}" width="8" height="22" rx="1.5"/><rect x="1268" y="${y}" width="8" height="22" rx="1.5"/>`;
      }).join("\n      ")}
    </g>
    <!-- Subtle archival corner registration marks -->
    <g stroke="#F2EFE6" stroke-width="1.5" fill="none" opacity="0.62">
      <path d="M40 70 V40 H70"/><path d="M1210 40 H1240 V70"/>
      <path d="M40 650 V680 H70"/><path d="M1210 680 H1240 V650"/>
    </g>
    <!-- Subtle horizontal scanline sweep -->
    <line x1="28" y1="180" x2="1252" y2="180" stroke="#F2EFE6" stroke-opacity="0.1" stroke-width="1">
      <animate attributeName="y1" values="40;680;40" dur="11s" repeatCount="indefinite"/>
      <animate attributeName="y2" values="40;680;40" dur="11s" repeatCount="indefinite"/>
    </line>
    <g font-family="'IBM Plex Mono', monospace" font-size="11" letter-spacing="1.4" fill="#F2EFE6" opacity="0.7">
      <rect x="42" y="28" width="128" height="19" fill="#0B0D10" fill-opacity="0.65"/>
      <circle cx="54" cy="37.5" r="3.5" fill="#D94B3D" class="anim-blink"/>
      <text x="64" y="41">ARCHIVE 35MM</text>
      <rect x="1128" y="28" width="110" height="19" fill="#0B0D10" fill-opacity="0.65"/>
      <text x="1138" y="41">CHRONICLE I</text>
    </g>
  </g>`
        ),

        "overlay-theater-map-1948.svg": wrapOverlay(
            "theater-map-1948",
            "Animated 1948-1950 quarantine ring theater map overlay",
            `  <g opacity="0.82">
    <!-- Subtle graticule grid -->
    <g stroke="#67E8F9" stroke-opacity="0.12" stroke-width="1">
      ${[160, 320, 480, 640, 800, 960, 1120].map((x) => `<line x1="${x}" y1="40" x2="${x}" y2="680"/>`).join("")}
      ${[120, 240, 360, 480, 600].map((y) => `<line x1="40" y1="${y}" x2="1240" y2="${y}"/>`).join("")}
    </g>
    <!-- Quarantine red stamp rings over subtropical belt -->
    <g fill="none" stroke="#D94B3D">
      <circle cx="725" cy="378" r="54" stroke-width="2.2" class="anim-pulse"/>
      <circle cx="725" cy="378" r="76" stroke-width="1.2" stroke-dasharray="6 5" opacity="0.65"/>
      <circle cx="888" cy="340" r="42" stroke-width="1.8" class="anim-pulse"/>
      <circle cx="1055" cy="396" r="46" stroke-width="1.8" class="anim-pulse"/>
    </g>
    <!-- Steel-blue UN containment chevrons -->
    <g fill="none" stroke="#5DA6F0" stroke-width="2.4" stroke-linecap="round">
      <path d="M510 190 Q605 270 680 336" class="anim-dash"/>
      <path d="M350 265 Q510 315 665 362" class="anim-dash"/>
      <path d="M715 170 Q725 250 725 316" class="anim-dash"/>
    </g>
    <g font-family="'IBM Plex Mono', monospace" font-size="11" letter-spacing="1.2">
      <rect x="44" y="34" width="278" height="22" fill="#0B0D10" fill-opacity="0.78" stroke="#C59B38" stroke-width="1"/>
      <text x="54" y="49" fill="#F2EFE6">THEATER OVERLAY: RING QUARANTINE</text>
    </g>
    <!-- Brass compass rose -->
    <g transform="translate(1196,632)" opacity="0.75">
      <circle r="34" fill="#0B0D10" fill-opacity="0.6" stroke="#C59B38" stroke-width="1.5"/>
      <polygon points="0,-27 5,-5 0,27 -5,-5" fill="#4CB8FF" class="anim-spin"/>
      <text x="-4" y="-39" font-family="'IBM Plex Mono', monospace" font-size="10" fill="#F2EFE6">N</text>
    </g>
  </g>`
        ),

        "overlay-theater-map-1952.svg": wrapOverlay(
            "theater-map-1952",
            "Animated 1952-1954 three-way frontlines and Geneva supply vector overlay",
            `  <g opacity="0.86">
    <!-- Subtle tactical latitude/longitude lines -->
    <g stroke="#38BDF8" stroke-opacity="0.14" stroke-width="0.9">
      ${[160, 320, 480, 640, 800, 960, 1120].map((x) => `<line x1="${x}" y1="30" x2="${x}" y2="690"/>`).join("")}
      ${[180, 360, 540].map((y) => `<line x1="30" y1="${y}" x2="1250" y2="${y}"/>`).join("")}
    </g>
    <!-- UNCC coastal hold line (Signal Blue) -->
    <path d="M120 280 Q290 255 445 275 Q600 295 720 260" fill="none" stroke="#5DA6F0" stroke-width="2.6" class="anim-dash"/>
    <!-- NALF desert pressure arrows (Aviation Vermilion) -->
    <path d="M190 545 Q310 470 430 430" fill="none" stroke="#D94B3D" stroke-width="2.6" class="anim-dash"/>
    <path d="M620 560 Q570 480 515 435" fill="none" stroke="#D94B3D" stroke-width="2.2" class="anim-dash"/>
    <!-- GEC crater-to-Genoa-to-Alps line (Ozone Cyan) -->
    <path d="M475 390 Q460 280 510 175 T645 92" fill="none" stroke="#4CB8FF" stroke-width="2.8" class="anim-dash-slow"/>
    <g fill="#4CB8FF" class="anim-pulse">
      <circle cx="475" cy="390" r="8" fill-opacity="0.35" stroke="#C4E8FF" stroke-width="1.5"/>
      <circle cx="645" cy="92" r="7" fill-opacity="0.35" stroke="#C4E8FF" stroke-width="1.5"/>
    </g>
    <g font-family="'IBM Plex Mono', monospace" font-size="11" letter-spacing="1.2">
      <rect x="38" y="30" width="290" height="22" fill="#0B0D10" fill-opacity="0.82" stroke="#C87643" stroke-width="1"/>
      <text x="48" y="45" fill="#F5F2E8">THEATER OVERLAY: THREE-WAY STALEMATE</text>
    </g>
  </g>`
        ),

        "overlay-theater-map-2049.svg": wrapOverlay(
            "theater-map-2049",
            "Animated 1956-2049 global jet-stream spore dispersal overlay",
            `  <g opacity="0.88">
    <!-- Animated jet-stream spore ribbons carrying Cherenkovite dust globally -->
    <g fill="none" stroke-linecap="round">
      <path d="M635 288 C745 268, 860 250, 1020 278 C1110 294, 1185 265, 1250 252" stroke="#67E8F9" stroke-width="2.5" opacity="0.72" class="anim-dash"/>
      <path d="M635 288 C510 272, 390 282, 240 258 C155 244, 90 266, 28 282" stroke="#4CB8FF" stroke-width="2.2" opacity="0.65" class="anim-dash-slow"/>
      <path d="M640 318 C750 385, 890 420, 1055 462 C1120 480, 1175 500, 1242 520" stroke="#38BDF8" stroke-width="2" opacity="0.58" class="anim-dash"/>
      <path d="M620 312 C515 380, 395 435, 310 510" stroke="#E89D24" stroke-width="1.8" opacity="0.52" class="anim-dash-slow"/>
    </g>
    <!-- 50th parallel safety band indicator -->
    <line x1="20" y1="204" x2="1260" y2="204" stroke="#C4E8FF" stroke-width="1" stroke-dasharray="10 6" opacity="0.48"/>
    <text x="34" y="196" font-family="'IBM Plex Mono', monospace" font-size="10.5" fill="#C4E8FF" opacity="0.78">50°N — NORTHERN SANCTUARY BAND</text>
    <!-- Expanding spore bloom pulses -->
    <g fill="none" stroke="#67E8F9" class="anim-pulse">
      <circle cx="640" cy="296" r="24" stroke-width="1.5"/>
      <circle cx="885" cy="298" r="32" stroke-width="1.2" opacity="0.55"/>
      <circle cx="290" cy="316" r="26" stroke-width="1.2" opacity="0.55"/>
    </g>
    <!-- Time-lapse year ticker indicator -->
    <g font-family="'IBM Plex Mono', monospace" font-size="12" letter-spacing="1.5">
      <rect x="1002" y="28" width="242" height="26" fill="#0B0D10" fill-opacity="0.86" stroke="#4CB8FF" stroke-width="1.2"/>
      <circle cx="1018" cy="41" r="4" fill="#4CB8FF" class="anim-blink"/>
      <text x="1030" y="45" fill="#E0F7FF">1956 → 2049 DISPERSION</text>
    </g>
  </g>`
        ),

        "overlay-viewfinder.svg": wrapOverlay(
            "viewfinder",
            "Night surveillance camera viewfinder reticle and focus ring overlay",
            `  <g opacity="0.86">
    <!-- Dark vignette mask framing long lens -->
    <rect x="0" y="0" width="1280" height="720" fill="none" stroke="#0B0D10" stroke-width="38"/>
    <circle cx="640" cy="360" r="306" fill="none" stroke="#67E8F9" stroke-width="1.4" stroke-opacity="0.55"/>
    <circle cx="640" cy="360" r="286" fill="none" stroke="#67E8F9" stroke-width="0.9" stroke-dasharray="4 8" stroke-opacity="0.48"/>
    <!-- Crosshair & stadia ticks -->
    <g stroke="#C4E8FF" stroke-width="1.2" opacity="0.72">
      <line x1="352" y1="360" x2="606" y2="360"/>
      <line x1="674" y1="360" x2="928" y2="360"/>
      <line x1="640" y1="74" x2="640" y2="328"/>
      <line x1="640" y1="392" x2="640" y2="646"/>
      ${[-120, -80, -40, 40, 80, 120].map((d) => `<line x1="${640 + d}" y1="354" x2="${640 + d}" y2="366"/>`).join("")}
      <circle cx="640" cy="360" r="18" fill="none" stroke="#E0F7FF" stroke-width="1.2"/>
    </g>
    <!-- Subtle shutter exposure readouts -->
    <g font-family="'IBM Plex Mono', monospace" font-size="11" fill="#C4E8FF" opacity="0.82">
      <rect x="34" y="30" width="192" height="22" fill="#0B0D10" fill-opacity="0.8"/>
      <text x="44" y="45">LENS 400MM · f/2.8 · 02:40</text>
      <rect x="1084" y="666" width="160" height="22" fill="#0B0D10" fill-opacity="0.8"/>
      <circle cx="1098" cy="677" r="3.5" fill="#D94B3D" class="anim-blink"/>
      <text x="1108" y="681">FRAME 14 · EXP 1/8</text>
    </g>
  </g>`
        ),

        "overlay-triptych-clock.svg": wrapOverlay(
            "triptych-clock",
            "Synchronized 04:00 countdown telemetry overlay",
            `  <g opacity="0.88">
    <line x1="0" y1="50" x2="1280" y2="50" stroke="#C59B38" stroke-opacity="0.4" stroke-width="1"/>
    <g font-family="'IBM Plex Mono', monospace" font-size="11.5" letter-spacing="1.6">
      <rect x="514" y="14" width="252" height="28" rx="2" fill="#0B0D10" fill-opacity="0.9" stroke="#E89D24" stroke-width="1.4"/>
      <circle cx="534" cy="28" r="4" fill="#D94B3D" class="anim-blink"/>
      <text x="546" y="32" fill="#F2EFE6">SYNC TARGET · 04:00 UTC</text>
    </g>
    <g stroke="#E89D24" stroke-width="1.5" fill="none" opacity="0.55">
      <path d="M24 44 V20 H56"/><path d="M1224 20 H1256 V44"/>
      <path d="M24 676 V700 H56"/><path d="M1224 700 H1256 V676"/>
    </g>
  </g>`
        ),

        "overlay-silent-telemetry.svg": wrapOverlay(
            "silent-telemetry",
            "High-altitude silent weather telemetry grid",
            `  <g opacity="0.7">
    <g stroke="#C4E8FF" stroke-opacity="0.16" stroke-width="0.8" fill="none">
      <ellipse cx="640" cy="400" rx="480" ry="200"/>
      <ellipse cx="640" cy="400" rx="340" ry="140"/>
      <path d="M180 280 Q500 220 820 260 T1180 220" stroke="#67E8F9" stroke-opacity="0.45" stroke-width="1.6" class="anim-dash-slow"/>
    </g>
    <g font-family="'IBM Plex Mono', monospace" font-size="11" fill="#C4E8FF" letter-spacing="1.4">
      <text x="42" y="42">ALT 42,000 M · STRATOSPHERIC DRIFT</text>
      <text x="1038" y="42">04:04:00 UTC · SILENT</text>
    </g>
  </g>`
        )
    };
}
