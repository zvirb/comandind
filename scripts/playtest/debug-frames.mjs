// DEBUG, removed before merging: how many pictures a second the game draws, alone and with a window over it
import { _electron } from "playwright";
const [exe, mode] = process.argv.slice(2);
const args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
if (mode === "no-occlusion") args.push("--disable-features=CalculateNativeWinOcclusion");
for (let i = 0; i < 4; i++) {
    const program = await _electron.launch({ executablePath: exe, args });
    const page = await program.firstWindow();
    await page.getByRole("button", { name: "Skirmish", exact: true }).waitFor({ timeout: 60000 });
    const frames = () => Promise.race([
        page.evaluate(() => new Promise((done) => {
            let n = 0;
            const count = () => { n++; requestAnimationFrame(count); };
            requestAnimationFrame(count);
            setTimeout(() => done(`${n} frames in 4 s, ${document.visibilityState}, focus ${document.hasFocus()}`), 4000);
        })), new Promise((r) => setTimeout(r, 15000, "no answer"))]);
    console.log(mode, i, "alone:", await frames());
    await program.evaluate(({ BrowserWindow }) => {
        const over = new BrowserWindow({ show: false, backgroundColor: "#ff0000" });
        over.maximize(); over.show(); over.moveTop();
    });
    await new Promise((r) => setTimeout(r, 2000));
    console.log(mode, i, "covered:", await frames());
    const end = new Promise((r) => program.once("close", r));
    program.process().kill();
    await end;
}
process.exit(0);
