// The game as an installed program: its own window, its own files, no browser and no internet needed.
const path = require("path");
const { app, BrowserWindow, dialog, Menu, protocol, session, shell } = require("electron");
const { answer } = require("./gameFiles.cjs");

// Saved matches and settings belong to this address, so it must never change
const HOME = "app://game/";
const root = app.isPackaged ? path.join(process.resourcesPath, "game") : path.join(__dirname, "../dist-web");

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
// Laptops with two graphics cards start programs on the slow one
app.commandLine.appendSwitch("force_high_performance_gpu");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

// Players type names, not prose. (On Linux, which friends do not get, Electron still fetches a word list.)
app.on("session-created", (created) => created.setSpellCheckerEnabled(false));

let window = null;

function openWindow() {
    window = new BrowserWindow({
        width: 1600,
        height: 900,
        minWidth: 1024,
        minHeight: 640,
        show: false,
        backgroundColor: "#000000",
        title: "Command & Independence",
        webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false }
    });
    window.once("ready-to-show", () => {
        window.maximize();
        window.show();
    });
    window.on("closed", () => { window = null; });
    window.webContents.on("before-input-event", (event, input) => {
        if (input.type !== "keyDown" || input.isAutoRepeat) return;
        if (input.key === "F11" || (input.key === "Enter" && input.alt)) {
            window.setFullScreen(!window.isFullScreen());
            event.preventDefault();
        }
    });
    // The game asks before a match is left. A browser shows that question itself; here the window would just not close
    window.webContents.on("will-prevent-unload", (event) => {
        const leave = dialog.showMessageBoxSync(window, {
            type: "question",
            buttons: ["Leave", "Keep playing"],
            defaultId: 1,
            cancelId: 1,
            noLink: true,
            title: "Command & Independence",
            message: "Leave the match?",
            detail: "What you did since your last save will be lost."
        }) === 0;
        if (leave) event.preventDefault();
    });
    if (process.env.BEAT) { // DEBUG: a beat twice a second from the page; gaps show that the page stands still
        window.webContents.once("dom-ready", () => window.webContents.executeJavaScript("{let n=0;setInterval(()=>fetch('/beat?'+(++n)+'&'+Math.round(performance.now())),500);let f=0;const c=()=>{f++;requestAnimationFrame(c)};c();setInterval(()=>fetch('/frames?'+f),5000)}"));
        setTimeout(() => {
            require("fs").writeFileSync(process.env.BEAT, JSON.stringify(globalThis.beats));
            app.exit(0);
        }, 45000);
    }
    window.loadURL(HOME);
}

// A page of the game never leads the window elsewhere; web links open in the browser
app.on("web-contents-created", (event, contents) => {
    contents.on("will-navigate", (navigation, url) => {
        if (!url.startsWith(HOME)) navigation.preventDefault();
    });
    contents.setWindowOpenHandler(({ url }) => {
        // The separate battle views are empty windows that the game fills itself
        if (url === "about:blank" || url === "") return { action: "allow", overrideBrowserWindowOptions: { backgroundColor: "#000000" } };
        if (url.startsWith("https://")) shell.openExternal(url);
        return { action: "deny" };
    });
});

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on("second-instance", () => {
        if (!window) return;
        if (window.isMinimized()) window.restore();
        window.focus();
    });
    app.whenReady().then(() => {
        const open = globalThis.openRequests = {}; // DEBUG
        let id = 0;
        protocol.handle("app", async (request) => {
            if (/\/(beat|frames)\?/.test(request.url)) {
                (globalThis.beats ??= []).push([Math.round(performance.now()), request.url.slice(10)]);
                return new Response("ok");
            }
            const key = `${++id} ${request.url} ${request.headers.get("Range")}`;
            open[key] = "asked";
            const reply = await answer(root, request);
            if (!reply.body) { delete open[key]; return reply; }
            let bytes = 0;
            open[key] = "answered";
            const reader = reply.body.getReader();
            return new Response(new ReadableStream({
                async pull(to) {
                    const { done, value } = await reader.read();
                    if (done) { delete open[key]; to.close(); return; }
                    bytes += value.length;
                    open[key] = `${bytes} of ${reply.headers.get("Content-Length")} at ${Math.round(performance.now())}`;
                    to.enqueue(value);
                },
                cancel(why) { open[key] += " cancelled"; return reader.cancel(why); }
            }), { status: reply.status, headers: reply.headers });
        });
        const allowed = new Set(["fullscreen", "pointerLock"]);
        session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(allowed.has(permission)));
        // No menu: its shortcuts, such as Ctrl+R and Ctrl+W, would end a match. A Mac needs one to quit and to copy text
        Menu.setApplicationMenu(process.platform === "darwin"
            ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { label: "Window", submenu: [{ role: "minimize" }, { role: "togglefullscreen" }] }])
            : null);
        openWindow();
        app.on("activate", () => { if (!window) openWindow(); });
    });
    app.on("window-all-closed", () => app.quit());
}
