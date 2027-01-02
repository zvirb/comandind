/**
 * Units of very large armies take turns with decisions that need not be made fifteen times a second, such as
 * looking round for a target (P10). Up to SMALL units everybody has a turn in every step, as always.
 *
 * It goes by the number of units, the step and the unit's id, so all players of a match and a loaded save agree.
 */
const SMALL = 600;
const LARGE = 1200;

/** In how many steps everybody has had one turn: 1, 2 or 4. The longest wait is about a quarter of a second. */
export function roundOfTurns(count) {
    if (count <= SMALL) return 1;
    return count <= LARGE ? 2 : 4;
}

/** Is it the turn of `entity` in this step, in a round of `steps`? */
export function hasTurn(entity, world, steps) {
    return steps === 1 || (entity.id + (world?.tick ?? 0)) % steps === 0;
}
