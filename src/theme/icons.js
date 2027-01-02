/** DS06 icon set: 24x24, 2px strokes, currentColor. */
const line = (body, join = "miter") =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="${join}" aria-hidden="true">${body}</svg>`;

export const ICONS = Object.freeze({
    move: line("<path d=\"M12 3v18M3 12h18\"/><path d=\"M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3\"/>"),
    attack: line("<circle cx=\"12\" cy=\"12\" r=\"7\"/><path d=\"M12 2v5M12 17v5M2 12h5M17 12h5\"/><circle cx=\"12\" cy=\"12\" r=\"1.5\" fill=\"currentColor\" stroke=\"none\"/>"),
    stop: line("<polygon points=\"8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8\"/><rect x=\"9\" y=\"9\" width=\"6\" height=\"6\" fill=\"currentColor\" stroke=\"none\"/>"),
    guard: line("<path d=\"M12 3l8 3v6c0 5-3.5 8.5-8 9.5-4.5-1-8-4.5-8-9.5V6l8-3z\"/><path d=\"M12 8v8M9 12h6\"/>"),
    convoy: line("<rect x=\"2\" y=\"15\" width=\"5\" height=\"5\"/><rect x=\"10\" y=\"10\" width=\"5\" height=\"5\"/><path d=\"M17 7l5-5M17.5 2H22v4.5\"/>"),
    scout: line("<path d=\"M2 12c4-7 16-7 20 0-4 7-16 7-20 0z\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\" fill=\"currentColor\" stroke=\"none\"/>", "round"),
    sell: line("<path d=\"M4 11l8-7 8 7\"/><path d=\"M6 10v10h12V10\"/><path d=\"M12 12v6M9.5 14.5L12 12l2.5 2.5\"/>"),
    repair: line("<path d=\"M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2z\"/><path d=\"M17 4l3 3\"/>"),
    power: line("<polygon points=\"13.5,2 4.5,13 11,13 10.5,22 19.5,11 13,11\" fill=\"currentColor\" stroke=\"none\"/>"),
    credits: line("<polygon points=\"12,2.5 19,8 16.5,21 7.5,21 5,8\"/><path d=\"M5 8h14M12 2.5l-3 5.5 3 13 3-13-3-5.5z\"/>"),
    deploy: line("<rect x=\"8\" y=\"8\" width=\"8\" height=\"8\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5\"/>"),
    capture: line("<path d=\"M5 21V4\"/><path d=\"M5 4h11l-2.5 4.5L16 13H5\"/>"),
    "res-food": line("<path d=\"M12 21V5\"/><path d=\"M12 10L7 7v4l5 2M12 10l5-3v4l-5 2M12 16l-5-3v4l5 2M12 16l5-3v4l-5 2\"/>"),
    "res-concrete": line("<rect x=\"3\" y=\"13\" width=\"10\" height=\"7\"/><rect x=\"11\" y=\"13\" width=\"10\" height=\"7\"/><rect x=\"7\" y=\"6\" width=\"10\" height=\"7\"/>"),
    "res-steel": line("<path d=\"M4 5h16M4 19h16M12 5v14\"/><rect x=\"9\" y=\"5\" width=\"6\" height=\"14\" fill=\"currentColor\" opacity=\"0.2\" stroke=\"none\"/>"),
    "res-diesel": line("<path d=\"M12 3C9 8 6 11.2 6 14.5a6 6 0 0 0 12 0C18 11.2 15 8 12 3z\"/><path d=\"M9.5 15a2.5 2.5 0 0 0 2.5 2.5\"/>"),
    "res-copper": line("<circle cx=\"12\" cy=\"12\" r=\"7\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19 12h2M3 12h2\"/>"),
    "res-crystal": line("<polygon points=\"12,2.5 19,8 16.5,21 7.5,21 5,8\"/><path d=\"M5 8h14M12 2.5l-3 5.5 3 13 3-13-3-5.5z\"/>"),
    "res-plastics": line("<polygon points=\"8,4 14,4 17,9 14,14 8,14 5,9\"/><path d=\"M14 14l2.5 4.5M17 9h4M11 14l-1.5 6\"/>"),
    "res-helium": line("<ellipse cx=\"12\" cy=\"9\" rx=\"6\" ry=\"6.5\"/><path d=\"M10 15.5h4M12 15.5V21M9 8a3 3 0 0 1 3-3\"/>"),
    "res-dirty-energy": line("<path d=\"M5 20V10h5v10M10 14h9v6H5\"/><path d=\"M15 4v5M12.5 6.5L15 4l2.5 2.5\"/><path d=\"M5 7c0-1.5 1.5-2.5 3-2.5\"/>"),
    "res-clean-energy": line("<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2.2 2.2M16.8 16.8L19 19M19 5l-2.2 2.2M7.2 16.8L5 19\"/>"),
    "res-smog": line("<path d=\"M6 16a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6-1.4A3.8 3.8 0 0 1 18 16H6z\"/><path d=\"M7 20h10\"/>"),
    // Frames of panels (UI96): a pin that is in, one that is out, close, and the corner to resize
    pinned: line("<path d=\"M9 3h6v7l3 4H6l3-4V3z\" fill=\"currentColor\"/><path d=\"M12 14v7\"/>"),
    unpinned: line("<g transform=\"rotate(40 12 12)\"><path d=\"M9 3h6v7l3 4H6l3-4V3z\"/><path d=\"M12 14v7\"/></g>"),
    close: line("<path d=\"M5.5 5.5l13 13M18.5 5.5l-13 13\"/>"),
    resize: line("<path d=\"M20 9L9 20M20 15.5L15.5 20\"/>"),
    lock: line("<rect x=\"5\" y=\"11\" width=\"14\" height=\"9\" fill=\"currentColor\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/>"),
    // Alerts (UI95)
    warning: line("<path d=\"M12 3.5L21.5 20h-19L12 3.5z\"/><path d=\"M12 10v4M12 17v.1\"/>"),
    lost: line("<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8.5 8.5l7 7M15.5 8.5l-7 7\"/>"),
    done: line("<path d=\"M4 12.5l5.5 5.5L20 6.5\"/>"),
    radio: line("<rect x=\"3\" y=\"10\" width=\"18\" height=\"10\"/><path d=\"M6 10L16 3M7 14.5h5M7 17h5\"/><circle cx=\"16.5\" cy=\"15\" r=\"2\"/>")
});
