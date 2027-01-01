import { StepPacer } from "../StepPacer.js";

const note = (pacer, step, picture, times = 100) => {
    for (let i = 0; i < times; i++) {
        pacer.noteStep(step);
        pacer.notePicture(picture);
    }
    return pacer;
};

test("only long steps are spread, and it does not switch to and fro in between", () => {
    const pacer = new StepPacer();
    expect(pacer.isSpreading).toBe(false);
    expect(note(pacer, 5, 4).isSpreading).toBe(false);
    expect(note(pacer, 11, 4).isSpreading).toBe(false);
    expect(note(pacer, 20, 4).isSpreading).toBe(true);
    expect(note(pacer, 11, 4).isSpreading).toBe(true);
    expect(note(pacer, 5, 4).isSpreading).toBe(false);
});

test("a step gets as many pieces as there is room for pictures beside it, two to four", () => {
    expect(note(new StepPacer(), 32, 6).pieceMs()).toBeCloseTo(8, 1); // room for eight pictures
    expect(note(new StepPacer(), 50, 10).pieceMs()).toBeCloseTo(50 / 3, 1); // for three
});

test("where pictures are slow, or a step leaves no time for two of them, steps stay whole", () => {
    expect(note(new StepPacer(), 30, 40).isSpreading).toBe(false);
    expect(note(new StepPacer(), 80, 6).isSpreading).toBe(false);
    const pacer = new StepPacer();
    for (let i = 0; i < 100; i++) {
        pacer.noteStep(30);
        pacer.notePicture(5, 100); // quick to prepare, but the graphics card takes long
    }
    expect(pacer.isSpreading).toBe(false);
});
