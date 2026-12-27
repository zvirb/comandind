/** A number that changes once per match step, read smoothly at any moment in between. */
export class SteppedValue {
    constructor() {
        this.tick = null;
    }

    /**
     * @param {number} value what it is after the latest step
     * @param {number} tick which step that was
     * @param {number} interpolation how far the picture is towards that step (0-1)
     */
    at(value, tick, interpolation = 1) {
        if (this.tick === null) this.last = value;
        if (tick !== this.tick) {
            this.previous = this.last;
            this.tick = tick;
        }
        this.last = value;
        return this.previous + (value - this.previous) * Math.min(1, Math.max(0, interpolation));
    }
}
