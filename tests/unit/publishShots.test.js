/** @jest-environment node */
import { execFileSync, spawnSync } from "child_process";
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";

const CLI = path.resolve(__dirname, "../../.agents/skills/game-check/scripts/publish-shots.mjs");
const PNG = Buffer.from("89504e470d0a1a0a", "hex");
const BRANCH = "refs/heads/pr-screenshots";

// "GitHub" here is a bare repository in a temporary folder. Nothing leaves this computer.
jest.setTimeout(60000);

describe("publish-shots command", () => {
    let base, github, root;
    const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
    const shot = (name, text = name) => {
        const file = path.join(base, name);
        writeFileSync(file, Buffer.concat([PNG, Buffer.from(text)]));
        return file;
    };
    const run = (...args) => {
        const { status, stdout } = spawnSync(process.execPath, [CLI, "--root", root, ...args], { encoding: "utf8" });
        return { status, out: JSON.parse(stdout) };
    };
    const onBranch = () => git(github, "ls-tree", "-r", "--name-only", BRANCH).split("\n");

    beforeEach(() => {
        base = mkdtempSync(path.join(tmpdir(), "shots-test-"));
        github = path.join(base, "github.git");
        root = path.join(base, "checkout");
        mkdirSync(root);
        git(base, "init", "-q", "--bare", github);
        git(github, "config", "uploadpack.allowFilter", "true");
        git(root, "init", "-q");
        git(root, "config", "user.name", "Test");
        git(root, "config", "user.email", "test@example.com");
        git(root, "remote", "add", "origin", "https://github.com/example/game.git");
        git(root, "config", `url.${github.replace(/\\/g, "/")}.insteadOf`, "https://github.com/example/game.git");
    });
    afterEach(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));

    test("without --push nothing is published", () => {
        const { status, out } = run("--job", "J05", shot("map.png"));
        expect(status).toBe(0);
        expect(out).toMatchObject({ result: "dry-run", commit: null, pictures: [{ path: "J05/map.png", status: "new" }] });
        expect(git(github, "for-each-ref")).toBe("");
    });

    test("--push creates the branch, then adds to it and keeps what was there", () => {
        run("--job", "J05", "--push", shot("map.png"));
        const { out } = run("--job", "M02", "--push", "--alt", "The new map", shot("after.png"));
        expect(out.result).toBe("published");
        expect(out.markdown).toBe("![The new map](https://github.com/example/game/blob/pr-screenshots/M02/after.png?raw=true)");
        expect(onBranch()).toEqual(["J05/map.png", "M02/after.png"]);
        expect(git(github, "rev-list", "--count", BRANCH)).toBe("2");
    });

    test("the same picture again makes no commit, and a different one needs --replace", () => {
        run("--job", "J05", "--push", shot("map.png"));
        expect(run("--job", "J05", "--push", shot("map.png")).out).toMatchObject({ result: "published", commit: null });
        const refused = run("--job", "J05", "--push", shot("map.png", "changed"));
        expect(refused.status).toBe(2);
        expect(refused.out.reason).toContain("--replace");
        expect(git(github, "rev-list", "--count", BRANCH)).toBe("1");
        expect(run("--job", "J05", "--push", "--replace", shot("map.png", "changed")).out.pictures[0].status).toBe("replaced");
    });

    test("when someone else pushes first, both sets of pictures survive", () => {
        run("--job", "J05", "--push", shot("map.png"));
        run("--job", "M02", "--push", shot("theirs.png"));
        const theirs = git(github, "rev-parse", BRANCH);
        git(github, "update-ref", BRANCH, `${theirs}~1`);
        // The first push meets a branch that moved after it was read.
        const hook = path.join(github, "hooks", "update");
        mkdirSync(path.dirname(hook), { recursive: true });
        writeFileSync(hook, `#!/bin/sh\n[ -f raced ] && exit 0\ntouch raced\ngit update-ref ${BRANCH} ${theirs}\n`);
        chmodSync(hook, 0o755);
        expect(run("--job", "C03", "--push", shot("ours.png")).status).toBe(0);
        expect(onBranch()).toEqual(["C03/ours.png", "J05/map.png", "M02/theirs.png"]);
    });

    test("bad input stops with exit 2 and a reason", () => {
        const text = path.join(base, "fake.png");
        writeFileSync(text, "not a picture");
        for (const [args, reason] of [
            [[shot("a.png")], "--job must be"],
            [["--job", "../x", shot("a.png")], "--job must be"],
            [["--job", "J05"], "at least one picture"],
            [["--job", "J05", path.join(base, "none.png")], "There is no picture"],
            [["--job", "J05", text], "does not contain"],
            [["--job", "J05", path.join(base, "notes.txt")], "not a .png, .gif or .webm"],
            [["--job", "J05", "--force", shot("a.png")], "--force"]
        ]) {
            const { status, out } = run(...args);
            expect(status).toBe(2);
            expect(out).toMatchObject({ result: "error", reason: expect.stringContaining(reason) });
        }
    });
});
