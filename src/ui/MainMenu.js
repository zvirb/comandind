import { MenuScreen } from "./MenuScreen.js";

/** Main menu: New Game works; the other entries wait for their jobs. */
export class MainMenu extends MenuScreen {
    constructor(app, uiLayer, onStartGame) {
        super(app, uiLayer, {
            title: "Command & Independent Thought",
            items: [
                { label: "New Game", onSelect: onStartGame },
                { label: "Load Game" },
                { label: "Options" },
                { label: "Exit" }
            ]
        });
    }
}
