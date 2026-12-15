import { createLogger, isDebugMode, resolveLogLevel } from "../logger.js";

describe("isDebugMode", () => {
    test.each([
        ["", false],
        ["?debug=1", true],
        ["?map=3&debug=1", true],
        ["?debug=0", false],
        ["?debug", false],
        ["?debug=sprites", false]
    ])("%j -> %s", (search, expected) => {
        expect(isDebugMode(search)).toBe(expected);
    });
});

describe("resolveLogLevel", () => {
    test.each([
        ["", "info"],
        ["?debug=1", "debug"],
        ["?log=warn", "warn"],
        ["?log=error&debug=1", "error"],
        ["?log=nonsense", "info"],
        ["?log=toString&debug=1", "debug"]
    ])("%j -> %s", (search, expected) => {
        expect(resolveLogLevel(search)).toBe(expected);
    });
});

describe("createLogger", () => {
    let spies;
    beforeEach(() => {
        spies = {};
        for (const name of ["error", "warn", "info", "log"]) {
            spies[name] = jest.spyOn(console, name).mockImplementation(() => {});
        }
    });

    test.each([
        ["silent", []],
        ["error", ["error"]],
        ["warn", ["error", "warn"]],
        ["info", ["error", "warn", "info"]],
        ["debug", ["error", "warn", "info", "log"]]
    ])("level %s prints through console.%j", (level, printed) => {
        const log = createLogger(level);
        log.error("e", 1);
        log.warn("w", 2);
        log.info("i", 3);
        log.debug("d", 4);

        const used = Object.keys(spies).filter((name) => spies[name].mock.calls.length > 0);
        expect(used).toEqual(printed);
        for (const name of used) expect(spies[name]).toHaveBeenCalledTimes(1);
    });

    test("uses the current console.error, so SecureErrorHandler's capture still sees errors", () => {
        const log = createLogger("error");
        const replaced = jest.spyOn(console, "error").mockImplementation(() => {});
        log.error("broke", "badly");
        expect(replaced).toHaveBeenCalledWith("broke", "badly");
    });
});
