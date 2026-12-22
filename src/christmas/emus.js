/**
 * Present-stealing emus. A stand-in until the real flock arrives.
 *
 * `mode` is the running ChristmasMode; see its "For the emus" methods.
 */
export function createEmus(_mode) {
    return {
        /** Runs inside the world step, before the crates. */
        update(_dt) {},
        /** Runs once per drawn frame. */
        render() {},
        /** The boomerang surprise: frighten every emu on the field. */
        scareAll() {},
        destroy() {}
    };
}
