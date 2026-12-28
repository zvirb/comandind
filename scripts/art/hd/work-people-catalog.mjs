/**
 * GV45 — Deterministic catalog of 32 1950s people-at-work sprites under
 * `art/shared/n-work-<id>/`, covering all 7 work categories in
 * `docs/gameplay/civil-services-and-flights.md` and all 4 regions
 * (`temperate`, `desert`, `alpine`, `winter`).
 *
 * Strictly 1947–1956 period look, zero team colour (`team: false`),
 * zero weapons, zero red cross/crescent, zero real airlines/badges/makers.
 */

const WORK_ANIMS = Object.freeze({
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    stand: Object.freeze({ frames: 2, fps: 2.2, loop: true }),
    work: Object.freeze({ frames: 4, fps: 7, loop: true }),
    sit: Object.freeze({ frames: 2, fps: 1.5, loop: true })
});

export const WORK_PEOPLE_SPECS = Object.freeze([
    // Police & court (7)
    { id: "n-work-constable-temperate", group: "police", role: "constable", region: "temperate", coat: "#28364A", accent: "#C8CCD2", hat: "peaked-cap", skin: "#D6A888", prop: "notebook", seed: 9101 },
    { id: "n-work-constable-desert", group: "police", role: "constable", region: "desert", coat: "#C2B08C", accent: "#4A3E30", hat: "desert-kepi", skin: "#BC8C66", prop: "whistle", seed: 9102 },
    { id: "n-work-constable-alpine", group: "police", role: "constable", region: "alpine", coat: "#31443E", accent: "#B83A32", hat: "alpine-cap", skin: "#D6A88A", prop: "notebook", seed: 9103 },
    { id: "n-work-constable-winter", group: "police", role: "constable", region: "winter", coat: "#2A323E", accent: "#9CA4AE", hat: "ushanka-badge", skin: "#D8AE92", prop: "baton-wood", seed: 9104 },
    { id: "n-work-traffic-policeman", group: "police", role: "traffic", region: "temperate", coat: "#263448", accent: "#ECEAE2", hat: "white-top-cap", skin: "#D6A888", prop: "traffic-sleeves", seed: 9105 },
    { id: "n-work-detective", group: "police", role: "detective", region: "temperate", coat: "#9E8D72", accent: "#4A4136", hat: "fedora", skin: "#D4A686", prop: "notebook", seed: 9106 },
    { id: "n-work-judge-lawyer", group: "police", role: "judge", region: "temperate", coat: "#23252A", accent: "#ECEBE6", hat: "judge-wig", skin: "#D8AE90", prop: "brief-paper", seed: 9107 },

    // Airport (6)
    { id: "n-work-pilot", group: "airport", role: "pilot", region: "temperate", coat: "#24344C", accent: "#C8A43C", hat: "peaked-cap", skin: "#D6A888", prop: "flight-bag", seed: 9201 },
    { id: "n-work-cabin-crew", group: "airport", role: "cabin-crew", region: "temperate", coat: "#365B7A", accent: "#ECE8DC", hat: "pillbox-cap", skin: "#DAB092", prop: "tray", seed: 9202 },
    { id: "n-work-air-mechanic", group: "airport", role: "mechanic", region: "temperate", coat: "#4B5D6B", accent: "#2F353C", hat: "flatcap", skin: "#D0A080", prop: "wrench", seed: 9203 },
    { id: "n-work-marshaller", group: "airport", role: "marshaller", region: "temperate", coat: "#D4B63A", accent: "#2C3238", hat: "ear-muff-cap", skin: "#D6A888", prop: "marshall-bats", seed: 9204 },
    { id: "n-work-customs-officer", group: "airport", role: "customs", region: "desert", coat: "#5C5846", accent: "#C8A848", hat: "peaked-cap", skin: "#C2926C", prop: "clipboard", seed: 9205 },
    { id: "n-work-air-passenger", group: "airport", role: "passenger", region: "temperate", coat: "#6C5644", accent: "#8C3D38", hat: "fedora", skin: "#D8AE90", prop: "suitcase", seed: 9206 },

    // Railway & port (6)
    { id: "n-work-engine-driver", group: "railway-port", role: "engine-driver", region: "alpine", coat: "#314256", accent: "#6B523C", hat: "driver-cap", skin: "#D2A284", prop: "oil-can", seed: 9301 },
    { id: "n-work-conductor", group: "railway-port", role: "conductor", region: "temperate", coat: "#283240", accent: "#A83632", hat: "peaked-cap", skin: "#D6A888", prop: "lantern", seed: 9302 },
    { id: "n-work-station-porter", group: "railway-port", role: "porter", region: "temperate", coat: "#485C4E", accent: "#2D362E", hat: "flatcap", skin: "#D0A080", prop: "suitcase", seed: 9303 },
    { id: "n-work-crane-driver", group: "railway-port", role: "crane-driver", region: "winter", coat: "#5C4E3E", accent: "#C89A34", hat: "ushanka", skin: "#D4A688", prop: "clipboard", seed: 9304 },
    { id: "n-work-sailor", group: "railway-port", role: "sailor", region: "desert", coat: "#ECE8DC", accent: "#2D4668", hat: "sailor-cap", skin: "#BE8E68", prop: "rope-coil", seed: 9305 },
    { id: "n-work-lighthouse-keeper", group: "railway-port", role: "keeper", region: "alpine", coat: "#C8A43C", accent: "#2E3640", hat: "souwester", skin: "#D4A688", prop: "lantern", seed: 9306 },

    // Town works (4)
    { id: "n-work-dustman", group: "town-works", role: "dustman", region: "temperate", coat: "#4E5648", accent: "#8C8272", hat: "flatcap", skin: "#D0A080", prop: "tin-bin", seed: 9401 },
    { id: "n-work-lamp-fitter", group: "town-works", role: "lamp-fitter", region: "winter", coat: "#3D4C5A", accent: "#C8A43C", hat: "ushanka", skin: "#D6AA8E", prop: "lantern", seed: 9402 },
    { id: "n-work-road-worker", group: "town-works", role: "road-worker", region: "desert", coat: "#7C6E58", accent: "#C87D2E", hat: "desert-kepi", skin: "#B88660", prop: "shovel", seed: 9403 },
    { id: "n-work-chimney-sweep", group: "town-works", role: "sweep", region: "alpine", coat: "#242529", accent: "#3E3F44", hat: "top-hat", skin: "#C8A084", prop: "flue-brush", seed: 9404 },

    // Trades & shops (4)
    { id: "n-work-butcher", group: "trades", role: "butcher", region: "temperate", coat: "#ECE8DC", accent: "#3D5C78", hat: "flatcap", skin: "#D8AC8E", prop: "cleaver", seed: 9501 },
    { id: "n-work-barber", group: "trades", role: "barber", region: "desert", coat: "#ECEBE6", accent: "#8C3A38", hat: "none", skin: "#C2926C", prop: "scissors", seed: 9502 },
    { id: "n-work-smith-carpenter", group: "trades", role: "smith", region: "alpine", coat: "#6B523C", accent: "#4A423C", hat: "flatcap", skin: "#D0A080", prop: "hammer", seed: 9503 },
    { id: "n-work-waiter-page", group: "trades", role: "waiter", region: "temperate", coat: "#26282E", accent: "#ECEAE2", hat: "pillbox-cap", skin: "#D6A888", prop: "tray", seed: 9504 },

    // Learning & news (3)
    { id: "n-work-professor", group: "learning-news", role: "professor", region: "temperate", coat: "#6E5A46", accent: "#8C3D38", hat: "fedora", skin: "#D8AC8E", prop: "book", seed: 9601 },
    { id: "n-work-lab-assistant", group: "learning-news", role: "lab-assistant", region: "alpine", coat: "#ECEAE2", accent: "#4B6878", hat: "none", skin: "#D6AA8C", prop: "glass-flask", seed: 9602 },
    { id: "n-work-camera-crew", group: "learning-news", role: "camera-crew", region: "temperate", coat: "#4E4C46", accent: "#2A2C30", hat: "flatcap", skin: "#D4A688", prop: "news-camera", seed: 9603 },

    // Days out (2)
    { id: "n-work-zoo-keeper", group: "days-out", role: "zoo-keeper", region: "temperate", coat: "#5C6848", accent: "#3E4432", hat: "peaked-cap", skin: "#D4A686", prop: "feed-bucket", seed: 9701 },
    { id: "n-work-lifeguard-referee", group: "days-out", role: "lifeguard", region: "desert", coat: "#B83A32", accent: "#ECE8DC", hat: "white-top-cap", skin: "#BC8C66", prop: "lifebuoy", seed: 9702 }
].map((s) => Object.freeze({
    ...s,
    size: Object.freeze([48, 48]),
    anchor: Object.freeze([0.5, 0.72]),
    facings: 8,
    team: false,
    animations: WORK_ANIMS
})));

export function spriteJsonForWorkPerson(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: false,
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}
