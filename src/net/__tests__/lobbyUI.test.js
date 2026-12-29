/**
 * @jest-environment jsdom
 */
import { InMemoryLobbyHub, InMemoryLobbyTransport, LobbyClient } from "../LobbyClient.js";
import { LobbyUI } from "../LobbyUI.js";

async function flush() {
    await Promise.resolve();
    await Promise.resolve();
}

describe("MP03 LobbyUI (create/join by code, faction/colour/team, ready, chat)", () => {
    test("two LobbyUI instances sync players, selections, chat, and start deterministically", async () => {
        const hub = new InMemoryLobbyHub();
        const hostContainer = document.createElement("div");
        const guestContainer = document.createElement("div");
        document.body.append(hostContainer, guestContainer);

        const hostClient = new LobbyClient({ transport: new InMemoryLobbyTransport(hub) });
        const guestClient = new LobbyClient({ transport: new InMemoryLobbyTransport(hub) });

        let hostStarted = null;
        let guestStarted = null;
        const hostUI = new LobbyUI(hostContainer, { client: hostClient, onMatchStarted: (m) => { hostStarted = m; } });
        const guestUI = new LobbyUI(guestContainer, { client: guestClient, onMatchStarted: (m) => { guestStarted = m; } });

        // Host creates lobby
        hostContainer.querySelector("[data-testid='lobby-name-input']").value = "Alice";
        hostContainer.querySelector("[data-testid='lobby-create-btn']").click();
        await flush();

        const displayedCode = hostContainer.querySelector("[data-testid='lobby-code-display']").textContent;
        expect(displayedCode).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);

        // Invalid code shows error
        guestContainer.querySelector("[data-testid='lobby-code-input']").value = "BAD";
        guestContainer.querySelector("[data-testid='lobby-join-btn']").click();
        await flush();
        expect(guestContainer.querySelector("[data-testid='lobby-error']").textContent).toContain("valid");

        // Guest joins by formatted code
        guestContainer.querySelector("[data-testid='lobby-name-input']").value = "Bob";
        guestContainer.querySelector("[data-testid='lobby-code-input']").value = displayedCode;
        guestContainer.querySelector("[data-testid='lobby-join-btn']").click();
        await flush();

        expect(hostContainer.querySelector("[data-testid='lobby-players']").children).toHaveLength(2);
        expect(guestContainer.querySelector("[data-testid='lobby-players']").children).toHaveLength(2);

        // Guest changes faction, colour, team
        const gFaction = guestContainer.querySelector("[data-testid='lobby-faction-select']");
        gFaction.value = "factionC";
        gFaction.dispatchEvent(new Event("change"));
        await flush();

        const gColor = guestContainer.querySelector("[data-testid='lobby-color-select']");
        gColor.value = "#22c55e";
        gColor.dispatchEvent(new Event("change"));
        await flush();

        const gTeam = guestContainer.querySelector("[data-testid='lobby-team-select']");
        gTeam.value = "2";
        gTeam.dispatchEvent(new Event("change"));
        await flush();

        // Both chat and both see each other
        const hChat = hostContainer.querySelector("[data-testid='lobby-chat-input']");
        hChat.value = "Ready on four-corners?";
        hostContainer.querySelector("[data-testid='lobby-chat-send']").click();
        await flush();

        const gChat = guestContainer.querySelector("[data-testid='lobby-chat-input']");
        gChat.value = "Ready!";
        guestContainer.querySelector("[data-testid='lobby-chat-send']").click();
        await flush();

        expect(guestContainer.querySelector("[data-testid='lobby-chat-log']").textContent).toContain("Alice: Ready on four-corners?");
        expect(hostContainer.querySelector("[data-testid='lobby-chat-log']").textContent).toContain("Bob: Ready!");

        // Ready up both players & host starts
        hostContainer.querySelector("[data-testid='lobby-ready-btn']").click();
        await flush();
        guestContainer.querySelector("[data-testid='lobby-ready-btn']").click();
        await flush();

        expect(hostClient.state.players.map((p) => [p.name, p.ready])).toEqual([
            ["Alice", true],
            ["Bob", true]
        ]);
        const startBtn = hostContainer.querySelector("[data-testid='lobby-start-btn']");
        expect(startBtn.disabled).toBe(false);
        startBtn.click();
        await flush();

        expect(hostStarted).toBeTruthy();
        expect(guestStarted).toEqual(hostStarted);
        expect(hostStarted.players.map((p) => [p.name, p.faction, p.color, p.team])).toEqual([
            ["Alice", "factionA", "#3b82f6", 1],
            ["Bob", "factionC", "#22c55e", 2]
        ]);

        hostUI.destroy();
        guestUI.destroy();
        hostContainer.remove();
        guestContainer.remove();
    });
});
