/** @jest-environment jsdom */
/** GM35: the clock and the points, as all sides see them. */
import { createMatchState } from "../../game/matchState.js";
import { POINT_PARTS, pointsTable, stepSetEnd } from "../../game/setEnd.js";
import { PointsBoard, pointsBoardModel, setEndMessage } from "../PointsBoard.js";

const describeSide = (side) => ({ name: side.toUpperCase(), colorIndex: side === "a" ? 0 : 1 });
const matchAt = (minute, land) => {
    const match = createMatchState({ setEndMinutes: 30, players: [{ id: "a", faction: "factionA" }, { id: "b", faction: "factionB" }] });
    const now = minute * 60_000;
    const news = stepSetEnd(match, pointsTable(match, ["a", "b"], land, now), now);
    return { match, now, news };
};
const modelOf = ({ match, now }) => pointsBoardModel(match.setEnd, { nowMs: now, playerId: "b", describe: describeSide });

test("shows the time left and all sides, the best first", () => {
    const model = modelOf(matchAt(5, { a: 4, b: 10 }));
    expect(model.clock).toBe("25:00");
    expect(model.rows.map(({ members, score, isOwn }) => [members[0].name, score, isOwn])).toEqual([["B", 33, true], ["A", 13, false]]);
    expect(pointsBoardModel(null, { describe: describeSide })).toBeNull();
});

test("a click opens the list, and every row adds up", () => {
    const board = new PointsBoard();
    board.render(modelOf(matchAt(5, { a: 4, b: 10 })));
    expect(board.list.hidden).toBe(true);
    board.bar.click();
    expect(board.list.hidden).toBe(false);
    for (const row of board.list.querySelectorAll("tbody tr")) {
        const numbers = [...row.querySelectorAll(".is-num")].map((cell) => parseInt(cell.textContent, 10));
        expect(numbers).toHaveLength(POINT_PARTS.length + 1);
        expect(numbers.slice(0, -1).reduce((x, y) => x + y)).toBe(numbers.at(-1));
    }
    board.destroy();
    expect(document.getElementById("points-board")).toBeNull();
});

test("says what comes: the counting, and a tie", () => {
    const late = matchAt(25, { a: 4, b: 10 });
    expect(late.news).toEqual(["start", "half", "counting", "five-minutes"]);
    expect(modelOf(late)).toMatchObject({ isCounted: true, note: "Average of 5 of 10 counts, one each minute." });
    const tie = matchAt(30, { a: 10, b: 10 });
    expect(modelOf(tie).clock).toBe("Overtime");
    for (const news of [...late.news, "last-minute", "overtime"]) expect(setEndMessage(tie.match.setEnd, news)).toBeTruthy();
    expect(setEndMessage(tie.match.setEnd, "over")).toBeNull();
});
