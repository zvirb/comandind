/** What the audio worker makes: takes of sound effects and of the band's instruments. */

import { renderVoice } from "../music/instruments.js";
import { renderEffect } from "./effects.js";

/** `job` is `{ key, effect, version }` or `{ key, instrument, note, seconds }`. */
export function renderJob(job) {
    return job.effect ? renderEffect(job.effect, job.version) : renderVoice(job.instrument, job.note, job.seconds);
}
