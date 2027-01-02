import { MissionHud, RadioQueue, readingSeconds } from "../MissionHud.js";

const goal = (id, more = {}) => ({ id, title: `Goal ${id}`, what: `What ${id}`, where: "", why: "", hint: "", optional: false, hidden: false, done: false, failed: false, progress: "", ...more });

describe("the radio", () => {
    test("keeps a message as long as it takes to read, and the next one waits for it", () => {
        const radio = new RadioQueue();
        const long = "word ".repeat(28);
        radio.add({ text: long });
        radio.add({ text: "Second." });
        expect(radio.current.text).toBe(long);
        radio.step(5);
        expect(radio.current.text).toBe(long);
        radio.step(5);
        expect(radio.current.text).toBe("Second.");
        radio.step(readingSeconds("Second."));
        expect(radio.current).toBeNull();
        expect(radio.log).toHaveLength(2);
    });
});

describe("the goal list", () => {
    let hud;
    let shown;
    beforeEach(() => {
        shown = [];
        hud = new MissionHud({ title: "Test", onShowGoal: (id) => shown.push(id) });
    });
    afterEach(() => hud.destroy());
    const titles = () => [...hud.list.querySelectorAll(".mission-goal__title")].map((node) => node.textContent);

    test("shows what is left to do, needed goals first, and nothing hidden", () => {
        hud.setGoals([goal("a", { optional: true }), goal("b", { done: true }), goal("c", { progress: "1 of 3" }), goal("d", { hidden: true })]);
        expect(titles()).toEqual(["Goal c", "Goal a optional"]);
        expect(hud.count.textContent).toBe("1/2");
        hud.doneButton.click();
        expect(titles()).toEqual(["Goal c", "Goal a optional", "Goal b"]);
    });

    test("folded, as on a phone, its head says what to do next", () => {
        hud.setFolded(true);
        hud.setGoals([goal("a", { optional: true }), goal("b"), goal("c")]);
        expect(hud.title.textContent).toBe("Goal b");
        hud.setFolded(false);
        expect(hud.title.textContent).toBe("Test");
    });

    test("marks a goal that came later as new, until the player opens it", () => {
        hud.setGoals([goal("a")]);
        hud.setGoals([goal("a"), goal("b")], new Set(["b"]));
        expect(hud.list.querySelectorAll(".is-new")).toHaveLength(1);
        hud.list.querySelector("[data-goal=b]").click();
        expect(hud.list.querySelectorAll(".is-new")).toHaveLength(0);
        expect(hud.list.textContent).toContain("What b");
        [...hud.list.querySelectorAll("button")].find((node) => node.textContent === "Show me where").click();
        expect(shown).toEqual(["b"]);
    });

    test("shows who speaks, warns in its own colour and keeps the words in the log", () => {
        hud.say({ speaker: "Col. Hollis", text: "Dust in the south.", channel: "command", warning: true });
        expect(hud.strip.hidden).toBe(false);
        expect(hud.strip.dataset.channel).toBe("warning");
        expect(hud.strip.textContent).toContain("Col. Hollis");
        hud.update(20);
        expect(hud.strip.hidden).toBe(true);
        hud.logButton.click();
        expect(hud.logBox.textContent).toContain("Dust in the south.");
    });

    test("leaves nothing on the page", () => {
        hud.destroy();
        expect(document.querySelector("#mission-goals, #mission-radio")).toBeNull();
    });
});
