/**
 * Putting down a wall (B35, docs/gameplay/walls-and-gates.md): the first click sets a post, and from there every click
 * draws the wall on to the pointer, straight or at 45 degrees. Holding the button down and letting go at the other end
 * does the same. The preview is `BaseBuildingSystem.planWall`, which the order asks too.
 */

import { PIXI_COLORS } from "../theme/pixi.js";
import { wallPieceOf } from "../ecs/building/wallLinks.js";
import { snapToWay } from "../ecs/building/wallSpans.js";

/** An order takes a step or two to arrive. So long the new post counts as standing. */
const ORDER_TICKS = 15;
/** How wide the wall itself is drawn in the preview, in shares of a tile. */
const WALL_WIDTH = 0.34;
const POST_WIDTH = 0.62;

export class WallTool {
    /**
     * @param {object} options
     * @param {BaseBuildingSystem} options.base
     * @param {(payload: object) => void} options.onPlace - sends the order
     */
    constructor({ base, playerId, buildingType, yardId = null, onPlace }) {
        Object.assign(this, { base, playerId, buildingType, yardId, onPlace });
        this.piece = wallPieceOf(buildingType, base.factionOf(playerId), base.buildingDefs);
        this.from = null; // tile of the post that the wall goes on from
        this.orderedAt = -Infinity; // tick at which that post was ordered
        this.plan = null;
        this.standalone = false;
        this.pressedOn = null; // tile under the pointer when the button went down
        this.key = "";
    }

    static fits(base, playerId, buildingType) {
        return wallPieceOf(buildingType, base.factionOf(playerId), base.buildingDefs)?.kind === "wall";
    }

    get hasReady() {
        return this.base.readyWallIndex(this.playerId, this.buildingType, this.yardId) >= 0;
    }

    /** What stands on a tile, the post just ordered included. */
    pieceAt(tile, grid = this.base.wallGrid(this.playerId)) {
        const standing = grid.at(tile.tx, tile.ty);
        if (standing && (standing.kind === "gun" || standing.family === this.piece.family)) return standing;
        const isOrdered = this.from && tile.tx === this.from.tx && tile.ty === this.from.ty && this.base.world.tick - this.orderedAt < ORDER_TICKS;
        return isOrdered ? { ...this.piece, tx: tile.tx, ty: tile.ty, width: 1, height: 1 } : null;
    }

    /** Look at the tile under the pointer again. @returns {boolean} whether the preview changed */
    move(tile, standalone = this.standalone) {
        this.standalone = standalone;
        const { from } = this;
        const key = JSON.stringify([tile, from, standalone, Math.floor(this.base.world.tick / 5)]);
        if (key === this.key) return false;
        this.key = key;
        const start = from && this.pieceAt(from);
        if (from && !start) this.from = null; // the order was refused, or the post was shot
        const { maxTiles } = this;
        const to = start ? snapToWay(start, tile.tx, tile.ty, maxTiles) : tile;
        this.target = to;
        this.plan = this.base.planWall(this.playerId, this.buildingType, to.tx, to.ty, {
            from: start ? this.from : null, standalone, yardId: this.yardId, assumed: start ? [start] : []
        });
        return true;
    }

    get maxTiles() {
        return this.base.buildingDefs.get(this.buildingType)?.effects?.maxWallSpanTiles;
    }

    /** Whether the pointer is on the post that the wall goes on from, where there is nothing to preview. */
    get isAtStart() {
        return Boolean(this.from && this.target && this.target.tx === this.from.tx && this.target.ty === this.from.ty);
    }

    /**
     * A click. On an own wall, gate or gun it goes on from there, anywhere else it builds.
     * @returns {{ok: boolean, reason?: string, missing?: object|null}}
     */
    press(tile, standalone = this.standalone) {
        this.key = "";
        this.move(tile, standalone);
        this.pressedOn = { ...tile };
        if (this.isAtStart) return { ok: true };
        if (!this.from && this.pieceAt(tile)) {
            this.from = { ...tile };
            this.orderedAt = -Infinity;
            this.key = "";
            this.move(tile, standalone);
            return { ok: true };
        }
        const { plan, target } = this;
        if (!plan?.valid) return { ok: false, reason: plan?.reason };
        if (plan.missing) return { ok: false, missing: plan.missing };
        if (!this.from && !this.hasReady) return { ok: false };
        this.onPlace({
            buildingType: this.buildingType,
            tileX: target.tx,
            tileY: target.ty,
            ...(this.from ? { fromX: this.from.tx, fromY: this.from.ty } : {}),
            ...(standalone ? { standalone: true } : {}),
            ...(this.yardId !== null ? { buildingId: this.yardId } : {})
        });
        // A wall that reached another one is finished
        const isClosed = plan.pieces.at(-1)?.isNew === false;
        this.from = isClosed ? null : { ...target };
        this.orderedAt = this.base.world.tick;
        this.key = "";
        return { ok: true, closed: isClosed };
    }

    /** The button came up. After dragging, that is the click at the other end. */
    release(tile) {
        const { pressedOn } = this;
        this.pressedOn = null;
        if (!pressedOn || !this.from || (pressedOn.tx === tile.tx && pressedOn.ty === tile.ty)) return null;
        const result = this.press(tile);
        this.pressedOn = null;
        return result;
    }

    cancelDrag() {
        this.pressedOn = null;
    }

    /** Let go of the wall. @returns {boolean} whether there was one and a new one can be started */
    back() {
        if (!this.from) return false;
        this.from = null;
        this.key = "";
        return this.hasReady;
    }

    /** The wall as it will run: a wide square for a post, a bar for what links them. */
    draw(graphics, tileSize) {
        const { plan } = this;
        if (!graphics || !plan) return;
        const middle = ({ tx, ty }) => [(tx + 0.5) * tileSize, (ty + 0.5) * tileSize];
        const start = plan.from ?? null;
        const colorOf = (isGood) => PIXI_COLORS[isGood ? "signal-place-ok" : "signal-place-bad"].color;
        const isAffordable = plan.valid && !plan.missing;
        if (plan.pieces.length > 0 && (start || plan.pieces.length > 1)) {
            const last = plan.pieces.at(-1);
            const [x, y] = middle(last);
            const first = plan.pieces[0];
            const dx = plan.pieces.length > 1 ? plan.pieces[1].tx - first.tx : Math.sign(last.tx - start.tx);
            const dy = plan.pieces.length > 1 ? plan.pieces[1].ty - first.ty : Math.sign(last.ty - start.ty);
            const [sx, sy] = middle({ tx: first.tx - dx, ty: first.ty - dy });
            graphics.moveTo(sx, sy).lineTo(x, y).stroke({ width: tileSize * WALL_WIDTH, color: colorOf(isAffordable), alpha: 0.45 });
        }
        for (const piece of plan.pieces) {
            const isGood = isAffordable && (!piece.check || piece.check.valid);
            const size = tileSize * (piece.role === "post" ? POST_WIDTH : WALL_WIDTH);
            const [x, y] = middle(piece);
            graphics.rect(x - size / 2, y - size / 2, size, size)
                .fill({ color: colorOf(piece.check && !piece.check.valid ? false : isGood), alpha: piece.isNew ? 0.6 : 0.25 })
                .stroke({ width: 2, color: colorOf(piece.check && !piece.check.valid ? false : isGood), alpha: 0.95 });
        }
    }

    /** The map grew. */
    shiftPosition(shift) {
        if (this.from) {
            const { x, y } = shift.tile({ x: this.from.tx, y: this.from.ty });
            this.from = { tx: x, ty: y };
        }
        this.pressedOn = null;
        this.key = "";
    }
}
