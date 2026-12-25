/** DS06 icon set: 24x24, 2px strokes, currentColor. */
const line = (body, join = "miter") =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="${join}" aria-hidden="true">${body}</svg>`;

export const ICONS = Object.freeze({
    move: line("<path d=\"M12 3v18M3 12h18\"/><path d=\"M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3\"/>"),
    attack: line("<circle cx=\"12\" cy=\"12\" r=\"7\"/><path d=\"M12 2v5M12 17v5M2 12h5M17 12h5\"/><circle cx=\"12\" cy=\"12\" r=\"1.5\" fill=\"currentColor\" stroke=\"none\"/>"),
    stop: line("<polygon points=\"8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8\"/><rect x=\"9\" y=\"9\" width=\"6\" height=\"6\" fill=\"currentColor\" stroke=\"none\"/>"),
    guard: line("<path d=\"M12 3l8 3v6c0 5-3.5 8.5-8 9.5-4.5-1-8-4.5-8-9.5V6l8-3z\"/><path d=\"M12 8v8M9 12h6\"/>"),
    sell: line("<path d=\"M4 11l8-7 8 7\"/><path d=\"M6 10v10h12V10\"/><path d=\"M12 12v6M9.5 14.5L12 12l2.5 2.5\"/>"),
    repair: line("<path d=\"M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2z\"/><path d=\"M17 4l3 3\"/>"),
    power: line("<polygon points=\"13.5,2 4.5,13 11,13 10.5,22 19.5,11 13,11\" fill=\"currentColor\" stroke=\"none\"/>"),
    credits: line("<polygon points=\"12,2.5 19,8 16.5,21 7.5,21 5,8\"/><path d=\"M5 8h14M12 2.5l-3 5.5 3 13 3-13-3-5.5z\"/>"),
    deploy: line("<rect x=\"8\" y=\"8\" width=\"8\" height=\"8\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5\"/>"),
    capture: line("<path d=\"M5 21V4\"/><path d=\"M5 4h11l-2.5 4.5L16 13H5\"/>")
});
