/** @jest-environment jsdom */
/** Menus that are opened again, or drawn again, show what the player was looking at. */
jest.mock("../../mapgen/generateInBackground.js", () => ({ generateInBackground: jest.fn() }));

import { createInitialCampaignProgress } from "../../campaign/campaignStore.js";
import { MapEditorModel, MapEditorScreen } from "../../editor/index.js";
import { LobbyUI } from "../../net/LobbyUI.js";
import { ResultsScene } from "../../scenes/menuScenes.js";
import { CampaignScreen } from "../CampaignScreen.js";
import { InGameMenu } from "../InGameMenu.js";
import { MainMenu } from "../MainMenu.js";
import { SaveLoadDialog } from "../SaveLoadDialog.js";
import { SettingsScreen } from "../SettingsScreen.js";
import { SkirmishSetupScreen } from "../SkirmishSetupScreen.js";
import { forgetPlaces } from "../kit/keepPlace.js";
import { createDefaultSkirmishSetup } from "../skirmishSetupModel.js";

const open = (screen) => {
    screen.show();
    return screen;
};
const named = (text, within = document) => [...within.querySelectorAll("button")].find((node) => node.textContent === text);

beforeEach(() => {
    localStorage.clear();
    forgetPlaces();
    document.body.replaceChildren();
});

test("settings: a click on a key doesn't scroll the list, and each tab keeps its place after Done", () => {
    let settings = open(new SettingsScreen({ initialTab: "hotkeys" }));
    settings.bodyEl.scrollTop = 300;
    const row = settings.root.querySelectorAll(".settings-hotkey-row")[10];
    row.querySelector("button").focus();
    row.querySelector("button").click();
    expect(settings.bodyEl.scrollTop).toBe(300);
    expect(document.activeElement.closest(".settings-hotkey-row").dataset.action).toBe(row.dataset.action);

    named("Sound").click();
    expect(settings.bodyEl.scrollTop).toBe(0);
    named("Hotkeys").click();
    expect(settings.bodyEl.scrollTop).toBe(300);
    settings.destroy();

    settings = open(new SettingsScreen());
    expect(settings.activeTab).toBe("hotkeys");
    expect(settings.bodyEl.scrollTop).toBe(300);
    settings.destroy();
    settings = new SettingsScreen({ initialTab: "sound" });
    expect(settings.activeTab).toBe("sound"); // what is asked for comes first
    settings.destroy();
});

test("campaign: a click on a mission doesn't scroll, and the same mission is open again until something was won", () => {
    const progress = createInitialCampaignProgress();
    let screen = open(new CampaignScreen(progress));
    screen.selectCampaign("geneva");
    screen.root.querySelector(".campaign-body").scrollTop = 90;
    screen.root.querySelector("[data-mission='3']").click();
    expect(screen.root.querySelector(".campaign-body").scrollTop).toBe(90);
    screen.destroy();

    screen = open(new CampaignScreen(progress));
    expect([screen.selectedCampaignId, screen.selectedMission]).toEqual(["geneva", 3]);
    expect(screen.root.querySelector(".campaign-body").scrollTop).toBe(90);
    screen.destroy();

    progress.campaigns.un.currentMission = 2;
    progress.campaigns.un.unlockedMission = 2;
    screen = new CampaignScreen(progress);
    expect([screen.selectedCampaignId, screen.selectedMission]).toEqual(["un", 2]);
    screen.destroy();
});

test("results: Campaigns goes back to the campaign that was played", () => {
    const change = jest.fn(() => Promise.resolve());
    const scene = new ResultsScene({ change }, {});
    scene.enter({ outcome: "lost", campaign: { campaignId: "front", missionNumber: 2 }, storyTold: true });
    scene.screen.onCampaign();
    expect(change).toHaveBeenCalledWith("campaign", { selectedCampaignId: "front" });
    scene.exit();
});

test("main menu: back from another screen, the button that led there has the focus", () => {
    const make = () => open(new MainMenu(null, null, () => {}, { campaignEnabled: true, onCampaign: () => menu.destroy() }));
    let menu = make();
    expect(document.activeElement.textContent).toBe("Skirmish");
    named("Campaign").click();
    menu = make();
    expect(document.activeElement.textContent).toBe("Campaign");
    menu.destroy();
});

test("skirmish setup: the chosen player and the scroll position are there again", () => {
    const setup = createDefaultSkirmishSetup();
    let screen = open(new SkirmishSetupScreen(setup));
    screen.selectSlot(1);
    screen.root.querySelector(".skirmish-rules").scrollTop = 140;
    screen.notifyChange();
    screen.destroy();
    screen = open(new SkirmishSetupScreen(setup));
    expect(screen.selectedSlotIndex).toBe(1);
    expect(screen.root.querySelector(".skirmish-rules").scrollTop).toBe(140);
    screen.destroy();
});

test("map editor: the tool, the brush and the zoom are there again", () => {
    const model = new MapEditorModel({ width: 48, height: 36 });
    let editor = open(new MapEditorScreen({ model }));
    editor.selectTool("cliff");
    editor.selectBrush(3);
    editor.tilePx = 40;
    editor.destroy();
    editor = open(new MapEditorScreen({ model }));
    expect([editor.activeTool, editor.brushSize, editor.tilePx]).toEqual(["cliff", 3, 40]);
    editor.destroy();
});

test("saved games: after a delete the list stays, with the focus on the next one", async () => {
    let slots = ["a", "b", "c"].map((id) => ({ id, name: id, kind: "manual" }));
    const dialog = new SaveLoadDialog({ listSlots: async () => slots, onDeleteSlot: async (id) => { slots = slots.filter((slot) => slot.id !== id); } });
    const settle = () => new Promise((done) => setTimeout(done));
    dialog.open();
    await settle();
    dialog.listEl.scrollTop = 60;
    const remove = dialog.listEl.querySelector("[data-slot-id='b'] [data-action='delete']");
    remove.focus();
    remove.click();
    await settle();
    expect(dialog.listEl.scrollTop).toBe(60);
    expect(document.activeElement.closest("[data-slot-id]").dataset.slotId).toBe("c");
    dialog.destroy();
});

test("pause menu: back from the settings, the Settings button has the focus", () => {
    const menu = new InGameMenu();
    menu.open();
    document.getElementById("ingame-menu-settings").focus();
    menu.setVisible(false);
    menu.setVisible(true);
    expect(document.activeElement.id).toBe("ingame-menu-settings");
    menu.close();
});

test("lobby: news from another player leaves what is being typed alone", () => {
    let news;
    const client = {
        sessionId: "me",
        state: { code: "ABC123", hostId: "me", status: "open", chat: [], players: [{ id: "me", name: "Me", team: 1, color: "#fff" }] },
        onState: (fn) => { news = fn; return () => {}; },
        onError: () => () => {},
        onMatchStarted: () => () => {}
    };
    const lobby = new LobbyUI(document.body, { client });
    const input = () => document.querySelector("[data-testid='lobby-chat-input']");
    input().value = "good lu";
    input().focus();
    news();
    expect(input().value).toBe("good lu");
    expect(document.activeElement).toBe(input());
    lobby.destroy();
});
