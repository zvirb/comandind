/**
 * The story scenes of the first war (CM17, CM18): which panels each side sees
 * before a mission, after a win and after a loss, and what is said over them.
 *
 * The words live in the voice packs, so the text on the screen and the voice
 * are always the same line: `cs-*` in public/locales/en/voices-cutscenes.json,
 * `sb1-*` in the chronicle (audio/chronicleCatalog.js). The pictures come from
 * the storyboard's manifest: the painted plate first, the vector drawing where
 * there is none. A panel gets its video by a `video` entry there, a path in the
 * storyboard's folder without its ending: both `.webm` and `.mp4` must exist.
 *
 * Who may see what is the table "How the campaigns follow the story" in
 * docs/expansion-2050/storyboard-1950-first-war.md.
 *
 * Pure: no DOM, so the tests run it in Node.
 */

import storyboard from "../../public/assets/story/storyboard-1/manifest.json";
import characters from "../../public/assets/story/characters/manifest.json";
import cutsceneVoices from "../../public/locales/en/voices-cutscenes.json";
import { CHRONICLE_BY_ID } from "../audio/chronicleCatalog.js";

const STORY_FOLDER = "assets/story/storyboard-1/";

/** Every panel that a side can know, its own part only where SIDE_VIEWS has one. */
export const SIDE_PANELS = Object.freeze({
    un: ["1.1", "1.3", "1.4", "2.1", "2.2", "2.3", "2.4", "3.4", "4.1", "4.2", "4.4", "4.5c", "4.8", "5.2", "5.3", "5.4"],
    front: ["1.1", "1.4", "3.1", "2.2", "3.2", "3.3", "3.4", "4.2", "4.5b", "4.8", "5.2", "5.3", "5.4"],
    geneva: ["1.2", "1.5", "2.3", "2.4", "3.3", "4.1", "4.3", "4.5", "4.6", "4.7", "4.8", "5.1", "5.2", "5.3", "5.4", "5.5"]
});

/** The part of a panel that belongs to one side and where that is, as shares of the picture, for the painting and for the drawing. */
export const SIDE_VIEWS = Object.freeze({
    "4.8": {
        un: { place: "UN bunker", plate: { x: 0, y: 0, w: 0.325, h: 1 }, drawing: { x: 0, y: 0, w: 0.33, h: 1 } },
        front: { place: "Above the cooling stations, Valais", plate: { x: 0.342, y: 0, w: 0.316, h: 1 }, drawing: { x: 0.335, y: 0, w: 0.33, h: 1 } }
    },
    "5.2": {
        // The shells over the dome, without the burning cooling stations below it
        un: { place: "Station One, Cyrenaica", plate: { x: 0.36, y: 0, w: 0.64, h: 0.5 }, drawing: { x: 0.5, y: 0, w: 0.5, h: 1 } },
        // The hand on the plunger, without the shells above it
        front: { place: "Cooling stations, Valais", plate: { x: 0, y: 0.22, w: 0.48, h: 0.78 }, drawing: { x: 0, y: 0, w: 0.5, h: 1 } }
    }
});
const WHOLE = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });

/** Where the camera starts and ends, left to right. An upright phone sees only about half of a picture at once. */
const PANS = {
    "1.1": [0.35, 0.78], "1.2": [0.3, 0.6], "1.3": [0.3, 0.78], "1.4": [0.45, 0.85], "1.5": [0.3, 0.6],
    "2.1": [0.7, 0.3], "2.2": [0.75, 0.5], "2.3": [0.75, 0.45], "2.4": [0.25, 0.75],
    "3.1": [0.85, 0.2], "3.2": [0.7, 0.3], "3.3": [0.2, 0.6], "3.4": [0.25, 0.8],
    "4.1": [0.3, 0.75], "4.2": [0.3, 0.6], "4.3": [0.2, 0.8], "4.4": [0.35, 0.65], "4.5": [0.2, 0.8], "4.5b": [0.25, 0.85],
    "4.5c": [0.2, 0.8], "4.6": [0.75, 0.35], "4.7": [0.75, 0.25], "4.8": [0.2, 0.85],
    "5.1": [0.2, 0.7], "5.2": [0.25, 0.75], "5.3": [0.5, 0.37], "5.4": [0.25, 0.8], "5.5": [0.35, 0.85]
};

/** Maps drawn for the vector panels lie across the people in the painted ones. */
const MAP_OVERLAY = /theater-map-19|triptych/;

/** Stands in for the scene of panel 1.1 until its own video is made (GV141): the film behind the main menu. */
const BORROWED_VIDEOS = { "1.1": "assets/video/crater" };

const PAGES = Object.freeze({
    un: { paper: "The London Morning Post", place: "London", headline: "Saboteurs!", text: "Armed saboteurs of the Non-Aligned Liberation Front blew up vital Alpine cooling stations, minutes before the United Nations opened fire on the overheated tower." },
    front: { paper: "The Cairo Lantern", place: "Cairo", headline: "Geneva's Greed", text: "Geneva built its largest crystal tower on stolen Cyrenaica land, and drove the whole circuit past every safe limit." },
    geneva: { paper: "Journal de Genève", place: "Geneva", headline: "UN Guns Did This", text: "United Nations railway guns shelled a civilian power station in the middle of Europe's celebration." }
});

const PANELS = new Map(storyboard.panels.map((panel) => [panel.id, panel]));
const CUTSCENE_LINES = new Map(cutsceneVoices.lines.map((line) => [line.id, line]));

/** Whose portrait stands beside which name. Others speak without one. */
const FACES = Object.freeze({
    "Chief Engineer": "vetter", "Child": "child", "Child from the Roof": "child", "Child from the Roof, now 18": "child",
    "Colonel Hollis": "hollis", "Dr. Ruth Lindqvist": "lindqvist", "Dr. Viktor Senn": "senn",
    "Father Boutros": "boutros", "Father Boutros Hanna": "boutros", "Fisherman": "fisherman", "Khalid Darwish": "khalid",
    "Lukas Meyer": "meyer", "Marcel Rochat": "rochat", "Radio Cairo": "fouad", "Radio Geneva": "delacroix",
    "Radio London": "ashworth", "Tariq el-Masri": "tariq", "Young Chemist": "young-chemist"
});
const CHARACTERS = new Map(characters.characters.map((character) => [character.slug, character]));

/** The portrait card of a speaker, at the age of that year, or null. */
export function portraitOf(speaker, year) {
    const character = CHARACTERS.get(FACES[speaker]);
    if (!character) return null;
    const ages = character.variants.filter(({ label }) => Number(/19\d\d/.exec(label)?.[0]) <= year);
    return `assets/story/characters/${ages.at(-1)?.file ?? character.portrait}`;
}

/** One recorded clip and who says what in it. No speaker: the narrator. */
function lineOf(id, year) {
    const turn = ({ speaker = null, text }) => ({ speaker, text, portrait: portraitOf(speaker, year) });
    const own = CUTSCENE_LINES.get(`cs-${id}`);
    if (own) return { voiceId: own.id, turns: [turn(own)] };
    const entry = CHRONICLE_BY_ID[id];
    if (!entry) throw new Error(`Unknown cutscene line: ${id}`);
    return { voiceId: entry.voiceId, turns: entry.turns.map(turn) };
}

function pictureOf(panel, side) {
    const view = SIDE_VIEWS[panel.id]?.[side];
    const drawing = { src: STORY_FOLDER + panel.file, view: view?.drawing ?? WHOLE };
    return {
        // First choice first; the next one takes its place where a file is missing
        sources: [panel.plate && { src: STORY_FOLDER + panel.plate, view: view?.plate ?? WHOLE }, drawing].filter(Boolean),
        overlay: view || !panel.overlay || MAP_OVERLAY.test(panel.overlay) ? null : STORY_FOLDER + panel.overlay,
        pan: view ? [0.4, 0.6] : PANS[panel.id] ?? [0.4, 0.6]
    };
}

function videoOf(panel, side) {
    if (SIDE_VIEWS[panel.id]?.[side]) return null; // the film of the whole panel would show what this side can't know
    const path = panel.video ? STORY_FOLDER + panel.video : BORROWED_VIDEOS[panel.id];
    return path ? { webm: `${path}.webm`, mp4: `${path}.mp4` } : null;
}

/** `lines`: ids as in `lineOf`. `pages`: front pages to lay over the picture, by side. `dark`: after a loss. */
function shot(side, panelId, lines, { pages = null, dark = false } = {}) {
    const panel = PANELS.get(panelId);
    if (!panel) throw new Error(`Unknown storyboard panel: ${panelId}`);
    // The front pages lie on the blue sky that all three of them show, not on the vault in the painting of 5.4
    const picture = pictureOf(pages ? PANELS.get("5.3") : panel, side);
    if (pages) picture.overlay = null;
    return Object.freeze({
        panelId,
        date: panel.date,
        place: pages ? null : SIDE_VIEWS[panelId]?.[side]?.place ?? panel.location,
        alt: pages ? "The morning's front pages" : panel.title,
        picture,
        video: pages || dark ? null : videoOf(panel, side),
        pages: pages?.map((id) => PAGES[id]) ?? null,
        dark,
        foleyId: CHRONICLE_BY_ID[`sb1-${panelId.replace(".", "-")}`]?.foleyIds[0] ?? null,
        lines: lines.map((id) => lineOf(id, Number(/19\d\d/.exec(panel.date)[0])))
    });
}

const scene = (campaignId, id, title, shots) => Object.freeze({
    id: `${campaignId}-${id}`,
    campaignId,
    title,
    shots: shots.map(([panelId, lines, how]) => shot(campaignId, panelId, lines, how))
});

const LOST = { dark: true };

const SCENES = [
    // The Red Ring
    scene("un", "opening", "The night it fell", [
        ["1.1", ["un-opening-1", "sb1-1-1", "un-opening-2"]],
        ["1.4", ["un-opening-3", "un-opening-4", "sb1-1-4", "un-opening-5"]]
    ]),
    scene("un", "1-before", "The red ring", [
        ["1.3", ["un-1-before-1", "sb1-1-3", "un-1-before-2"]],
        ["2.1", ["un-1-before-3", "sb1-2-1", "un-1-before-4"]]
    ]),
    scene("un", "1-won", "The same number", [["2.1", ["un-1-won-1", "un-1-won-2", "un-1-won-3"]]]),
    scene("un", "1-lost", "The next village", [["1.3", ["un-1-lost-1", "un-1-lost-2"], LOST]]),
    scene("un", "2-before", "The word of science", [
        ["2.2", ["un-2-before-1", "sb1-2-2"]],
        ["2.3", ["un-2-before-2", "sb1-2-3"]],
        ["2.4", ["un-2-before-3", "sb1-2-4"]]
    ]),
    scene("un", "2-won", "A load of ash", [["2.4", ["un-2-won-1", "un-2-won-2"]]]),
    scene("un", "2-lost", "Faster than concrete", [["2.3", ["un-2-lost-1", "un-2-lost-2"], LOST]]),
    scene("un", "3-before", "Until noon", [
        ["3.4", ["un-3-before-1", "sb1-3-4"]],
        ["4.1", ["un-3-before-2", "sb1-4-1", "un-3-before-3"]]
    ]),
    scene("un", "3-won", "One day of peace", [["4.2", ["un-3-won-1", "un-3-won-2", "un-3-won-3"]]]),
    scene("un", "3-lost", "No road home", [["4.1", ["un-3-lost-1", "un-3-lost-2"], LOST]]),
    scene("un", "4-before", "Hour four", [
        ["4.4", ["un-4-before-1", "sb1-4-4"]],
        ["4.5c", ["un-4-before-2", "sb1-4-5c", "un-4-before-3"]],
        ["4.8", ["un-4-before-4", "un-4-before-5"]]
    ]),
    scene("un", "4-won", "One third of the truth", [
        ["5.2", ["un-4-won-1", "un-4-won-2"]],
        ["5.3", []],
        ["5.4", ["un-4-won-3", "un-4-won-4", "un-4-won-5"], { pages: ["un"] }]
    ]),
    scene("un", "4-lost", "The bands begin to play", [["4.8", ["un-4-lost-1", "un-4-lost-2"], LOST]]),

    // Our Ground
    scene("front", "opening", "Beside our town", [["1.1", ["front-opening-1", "sb1-1-1", "front-opening-2"]]]),
    scene("front", "1-before", "Outside the gate", [
        ["1.4", ["front-1-before-1", "sb1-1-4", "front-1-before-2"]],
        ["3.1", ["front-1-before-3", "sb1-3-1", "front-1-before-4"]]
    ]),
    scene("front", "1-won", "One lamp", [["3.1", ["front-1-won-1", "front-1-won-2"]]]),
    scene("front", "1-lost", "New numbers", [["3.1", ["front-1-lost-1", "front-1-lost-2"], LOST]]),
    scene("front", "2-before", "Blue bands", [
        ["2.2", ["front-2-before-1", "sb1-2-2"]],
        ["3.2", ["front-2-before-2", "sb1-3-2", "front-2-before-3"]]
    ]),
    scene("front", "2-won", "Paper on the windscreen", [["3.2", ["front-2-won-1", "front-2-won-2"]]]),
    scene("front", "2-lost", "Twice as far", [["3.2", ["front-2-lost-1", "front-2-lost-2"], LOST]]),
    scene("front", "3-before", "The night trucks", [
        ["3.3", ["front-3-before-1", "front-3-before-2", "sb1-3-3", "front-3-before-3"]]
    ]),
    scene("front", "3-won", "The front page", [["3.4", ["front-3-won-1", "front-3-won-2", "front-3-won-3"]]]),
    scene("front", "3-lost", "The ship casts off", [["3.3", ["front-3-lost-1", "front-3-lost-2"], LOST]]),
    scene("front", "4-before", "The compass changes hands", [
        ["4.2", ["front-4-before-1", "front-4-before-2"]],
        ["4.5b", ["front-4-before-3", "sb1-4-5b"]],
        ["4.8", ["front-4-before-4", "front-4-before-5"]]
    ]),
    scene("front", "4-won", "One third of the truth", [
        ["5.2", ["front-4-won-1", "sb1-5-2"]],
        ["5.3", []],
        ["5.4", ["front-4-won-2", "front-4-won-3", "front-4-won-4"], { pages: ["front"] }]
    ]),
    scene("front", "4-lost", "One more way up", [["4.8", ["front-4-lost-1", "front-4-lost-2"], LOST]]),

    // The Clean-Up
    scene("geneva", "opening", "The floating magnet", [["1.2", ["geneva-opening-1", "sb1-1-2", "geneva-opening-2"]]]),
    scene("geneva", "1-before", "Eleven minutes", [["1.5", ["geneva-1-before-1", "geneva-1-before-2", "sb1-1-5"]]]),
    scene("geneva", "1-won", "Rain on the wall", [["1.5", ["geneva-1-won-1", "geneva-1-won-2"]]]),
    scene("geneva", "1-lost", "The dust grows", [["1.2", ["geneva-1-lost-1", "geneva-1-lost-2"], LOST]]),
    scene("geneva", "2-before", "Every gram", [
        ["2.3", ["geneva-2-before-1", "sb1-2-3"]],
        ["2.4", ["geneva-2-before-2", "geneva-2-before-3"]]
    ]),
    scene("geneva", "2-won", "Cold furnaces", [["3.3", ["geneva-2-won-1", "geneva-2-won-2", "geneva-2-won-3"]]]),
    scene("geneva", "2-lost", "One more night", [["2.4", ["geneva-2-lost-1", "geneva-2-lost-2"], LOST]]),
    scene("geneva", "3-before", "Good customers", [
        ["4.1", ["geneva-3-before-1", "sb1-4-1"]],
        ["4.3", ["geneva-3-before-2", "sb1-4-3", "geneva-3-before-3"]]
    ]),
    scene("geneva", "3-won", "The exact weapon", [["4.5", ["geneva-3-won-1", "geneva-3-won-2", "sb1-4-5", "geneva-3-won-3"]]]),
    scene("geneva", "3-lost", "Nobody else knows", [["4.1", ["geneva-3-lost-1", "geneva-3-lost-2"], LOST]]),
    scene("geneva", "4-before", "The first bill", [
        ["4.6", ["geneva-4-before-1", "sb1-4-6"]],
        ["4.7", ["geneva-4-before-2", "sb1-4-7"]],
        ["4.8", ["sb1-4-8", "geneva-4-before-3"]]
    ]),
    scene("geneva", "4-won", "The night Europe lit up", [
        ["5.1", ["geneva-4-won-1", "sb1-5-1"]],
        ["5.2", ["geneva-4-won-2", "sb1-5-2"]],
        ["5.3", []]
    ]),
    scene("geneva", "front-pages", "Three front pages", [
        ["5.4", ["geneva-front-pages-1", "geneva-front-pages-2", "geneva-front-pages-3"], { pages: ["un", "front", "geneva"] }],
        ["5.4", ["geneva-front-pages-4", "geneva-front-pages-5", "geneva-front-pages-6", "geneva-front-pages-7", "geneva-front-pages-8", "sb1-5-4"]]
    ]),
    scene("geneva", "jet-stream", "Jet stream", [["5.5", ["geneva-jet-stream-1", "geneva-jet-stream-2", "sb1-5-5"]]]),
    scene("geneva", "4-lost", "Another four o'clock", [["4.8", ["geneva-4-lost-1", "geneva-4-lost-2"], LOST]])
];

const BY_ID = new Map(SCENES.map((entry) => [entry.id, entry]));

export const getCutscene = (id) => BY_ID.get(id) ?? null;

/** All scenes of a campaign in the order of play. */
export const campaignCutscenes = (campaignId) => SCENES.filter((entry) => entry.campaignId === campaignId);

/** What leads to a mission. The opening comes before the first one, until the player has seen it. */
export function cutscenesBefore(campaignId, missionNumber, hasSeen = () => false) {
    const opening = `${campaignId}-opening`;
    return [missionNumber === 1 && !hasSeen(opening) ? opening : null, `${campaignId}-${missionNumber}-before`]
        .filter((id) => BY_ID.has(id));
}

/** What follows a mission. Winning Geneva's last one shows the whole truth. */
export function cutscenesAfter(campaignId, missionNumber, outcome) {
    const ids = [`${campaignId}-${missionNumber}-${outcome}`];
    if (ids[0] === "geneva-4-won") ids.push("geneva-front-pages", "geneva-jet-stream");
    return ids.filter((id) => BY_ID.has(id));
}
