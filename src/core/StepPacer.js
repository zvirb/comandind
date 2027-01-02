/**
 * Decides whether the next game step is worked out a piece at a time between pictures, and how large the pieces
 * are (P12). Times differ between computers; they only decide when something is worked out, never the result.
 */
const SPREAD_ABOVE_MS = 14; // a step this long is felt at 60 pictures a second
const WHOLE_BELOW_MS = 9;
const FEWEST_PIECES = 2;
const MOST_PIECES = 4; // at 60 pictures a second there are four to a step
const SLOWEST_MATCH = 0.8; // the share of its speed a match may lose to smooth pictures
const SCREEN_MS = 1000 / 60; // a picture may wait this long for the screen without costing anything
const WEIGHT = 0.1; // of the newest measurement

const mix = (old, value) => (old === null ? value : old + (value - old) * WEIGHT);

export class StepPacer {
    constructor(stepEveryMs = 1000 / 15) {
        this.stepEveryMs = stepEveryMs;
        this.stepMs = null;
        this.pictureMs = null;
        this.isSpreading = false;
    }

    /** A whole step took this long, all pieces together. */
    noteStep(ms) {
        this.stepMs = mix(this.stepMs, ms);
        // Where pictures themselves are slow there is nothing to gain: more of them would only hold the match up
        const room = this.room();
        if (this.stepMs < WHOLE_BELOW_MS || room < FEWEST_PIECES) this.isSpreading = false;
        else if (this.stepMs > SPREAD_ABOVE_MS && room > FEWEST_PIECES + 0.5) this.isSpreading = true;
    }

    /**
     * Preparing a picture took `ms`. `betweenMs`: from the picture before to this one, without the work on steps;
     * a graphics card that can't keep up shows only there.
     */
    notePicture(ms, betweenMs = 0) {
        this.pictureMs = mix(this.pictureMs, Math.max(ms, betweenMs - SCREEN_MS));
    }

    /** How many pictures fit in beside a step. */
    room() {
        return (this.stepEveryMs / SLOWEST_MATCH - (this.stepMs ?? 0)) / Math.max(1, this.pictureMs ?? 1);
    }

    /** How long to go on with a step before the next picture. */
    pieceMs() {
        return (this.stepMs ?? 0) / Math.min(MOST_PIECES, Math.max(FEWEST_PIECES, Math.floor(this.room())));
    }
}
