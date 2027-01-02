/**
 * How a story scene is shown (CM17): as videos or as pictures, when each line
 * is spoken, and where the camera stands over a picture. Pure, no DOM.
 */

export const CUTSCENE_MODES = Object.freeze(["auto", "videos", "pictures"]);

/** Videos want a big window and, where the browser says how much it has, this much memory. */
export const VIDEO_MIN_WIDTH = 1280;
export const VIDEO_MIN_HEIGHT = 720;
export const VIDEO_MIN_MEMORY_GB = 8;

/**
 * "videos" or "pictures". Phones and tablets always get pictures, whatever the
 * setting says, so that they never load a video.
 */
export function chooseCutsceneForm({ mode = "auto", layout = "computer", width = 0, height = 0, memoryGb, saveData = false } = {}) {
    if (layout !== "computer" || mode === "pictures") return "pictures";
    if (mode === "videos") return "videos";
    const bigEnough = width >= VIDEO_MIN_WIDTH && height >= VIDEO_MIN_HEIGHT;
    return bigEnough && !saveData && (memoryGb === undefined || memoryGb >= VIDEO_MIN_MEMORY_GB) ? "videos" : "pictures";
}

const LEAD_SEC = 0.9; // the picture alone before anybody speaks
const GAP_SEC = 0.45;
const TAIL_SEC = 0.9;
const SILENT_SEC = 4;
const LETTERS_PER_SEC = 15;

/** Time to read a line that nobody speaks. */
export const readingSeconds = (text) => Math.max(1.6, 0.7 + text.length / LETTERS_PER_SEC);

/**
 * When each line of a shot is heard and read.
 * @param {Array<{voiceId: string, turns: Array<{speaker: string|null, text: string}>}>} lines
 * @param {(voiceId: string) => number|null} secondsOf length of a clip, or null where it won't be heard
 */
export function planShot(lines, secondsOf = () => null) {
    const clips = [];
    const cues = [];
    let at = LEAD_SEC;
    for (const { voiceId, turns } of lines) {
        const spoken = secondsOf(voiceId);
        const letters = turns.map(({ text }) => Math.max(8, text.length));
        const total = letters.reduce((sum, count) => sum + count, 0);
        const start = at;
        turns.forEach((turn, i) => {
            const seconds = spoken ? spoken * letters[i] / total : readingSeconds(turn.text);
            cues.push({ ...turn, start: at, end: at + seconds, spoken: Boolean(spoken) });
            at += seconds;
        });
        if (spoken) clips.push({ voiceId, start, end: at });
        at += GAP_SEC;
    }
    return { clips, cues, duration: lines.length ? at - GAP_SEC + TAIL_SEC : SILENT_SEC };
}

/** The line that is being said, or was said last, and how far it has got. -1 before the first. */
export function cueAt(cues, time) {
    let index = -1;
    while (index + 1 < cues.length && cues[index + 1].start <= time) index++;
    if (index < 0) return { index, progress: 0 };
    const { start, end } = cues[index];
    return { index, progress: Math.min(1, (time - start) / (end - start)) };
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = (t) => t * t * (3 - 2 * t);

/** How the picture lies in the window: over all of it, or beside the text where it is much narrower. */
export function frameFor(view, aspect, width, height) {
    const shape = aspect * view.w / view.h;
    if (width <= height || shape >= 0.8 * width / height) return { width, height, beside: false };
    return { width: Math.round(height * shape), height, beside: true };
}

/**
 * The picture's box behind a frame, so that the frame is always filled and
 * never shows anything outside `view`. `progress` runs from 0 to 1 over a shot.
 */
export function aimCamera({ view, pan, aspect, width, height, progress = 1, still = false }) {
    const zoom = still ? 1 : 1.05 + 0.08 * ease(clamp(progress, 0, 1));
    const full = Math.max(width / view.w, height / view.h * aspect) * zoom; // width of the whole picture
    const tall = full / aspect;
    const where = still ? pan[1] : pan[0] + (pan[1] - pan[0]) * ease(clamp(progress, 0, 1));
    const left = clamp(width / 2 - (view.x + where * view.w) * full, width - (view.x + view.w) * full, -view.x * full);
    const top = clamp(height / 2 - (view.y + view.h / 2) * tall, height - (view.y + view.h) * tall, -view.y * tall);
    return { left, top, width: full, height: tall };
}
