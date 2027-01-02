import { formatLobbyCode } from "./protocol.js";
import { keepPlace } from "../ui/kit/keepPlace.js";

const FACTION_OPTIONS = [
    { value: "factionA", label: "UNCC" },
    { value: "factionB", label: "NALF" },
    { value: "factionC", label: "GEC" },
    { value: "civilian", label: "Civilian" }
];

const COLOR_OPTIONS = [
    { value: "#3b82f6", label: "Blue" },
    { value: "#ef4444", label: "Red" },
    { value: "#eab308", label: "Gold" },
    { value: "#22c55e", label: "Green" },
    { value: "#a855f7", label: "Purple" },
    { value: "#f97316", label: "Orange" },
    { value: "#06b6d4", label: "Teal" },
    { value: "#ec4899", label: "Pink" }
];

function makeEl(tag, attrs = {}, text = "") {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === "style" && typeof v === "object") {
            Object.assign(node.style, v);
        } else if (v !== undefined && v !== null && v !== false) {
            node.setAttribute(k, v === true ? "" : String(v));
        }
    }
    if (text) node.textContent = text;
    return node;
}

export class LobbyUI {
    constructor(container, { client, onClose = null, onMatchStarted = null } = {}) {
        this.container = container;
        this.client = client;
        this.onClose = onClose;
        this.onMatchStarted = onMatchStarted;
        this.errorMessage = "";
        this.disposed = false;

        this.root = makeEl("div", {
            "data-testid": "lobby-overlay",
            role: "dialog",
            "aria-label": "Multiplayer Lobby",
            style: {
                position: "fixed",
                inset: "0",
                background: "rgba(9, 13, 20, 0.86)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: "900",
                fontFamily: "system-ui, -apple-system, sans-serif",
                color: "#e2e8f0"
            }
        });

        this.panel = makeEl("div", {
            style: {
                width: "min(760px, 94vw)",
                maxHeight: "90vh",
                overflowY: "auto",
                background: "#141922",
                border: "1px solid #334155",
                borderRadius: "8px",
                padding: "20px 24px",
                boxShadow: "0 18px 48px rgba(0,0,0,0.55)"
            }
        });
        this.root.appendChild(this.panel);
        this.container.appendChild(this.root);

        this.unsubs = [
            this.client.onState(() => {
                this.errorMessage = "";
                this.render();
            }),
            this.client.onError((msg) => {
                this.errorMessage = msg;
                this.render();
            }),
            this.client.onMatchStarted((match) => {
                if (typeof this.onMatchStarted === "function") this.onMatchStarted(match);
                this.render();
            })
        ];

        this.render();
    }

    _buttonStyle(primary = false) {
        return {
            padding: "8px 14px",
            borderRadius: "5px",
            border: primary ? "1px solid #eab308" : "1px solid #475569",
            background: primary ? "#eab308" : "#1d2533",
            color: primary ? "#0f172a" : "#e2e8f0",
            fontWeight: "600",
            cursor: "pointer",
            fontSize: "13px"
        };
    }

    _inputStyle() {
        return {
            padding: "8px 10px",
            borderRadius: "5px",
            border: "1px solid #475569",
            background: "#0f141c",
            color: "#e2e8f0",
            fontSize: "13px"
        };
    }

    render() {
        if (this.disposed) return;
        // Another player's news must not take away what this one is typing or reading
        const part = (id) => this.panel.querySelector(`[data-testid="${id}"]`);
        const drafts = ["lobby-code-input", "lobby-chat-input"].map((id) => [id, part(id)?.value]);
        const log = part("lobby-chat-log");
        const isAtEnd = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 4;
        keepPlace(this.panel, () => {
            this.draw();
            for (const [id, text] of drafts) if (text && part(id)) part(id).value = text;
        });
        const next = part("lobby-chat-log");
        if (next && isAtEnd) next.scrollTop = next.scrollHeight;
    }

    draw() {
        this.panel.innerHTML = "";
        if (!this.client.state) {
            this._renderEntry();
        } else {
            this._renderRoom(this.client.state);
        }
    }

    _renderEntry() {
        const header = makeEl("div", {
            style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }
        });
        header.appendChild(makeEl("h2", { style: { margin: "0", fontSize: "20px", color: "#f7c948" } }, "Multiplayer Lobby"));
        const backBtn = makeEl("button", { type: "button", "data-testid": "lobby-back-btn", style: this._buttonStyle(false) }, "Back");
        backBtn.addEventListener("click", () => {
            if (typeof this.onClose === "function") this.onClose();
        });
        header.appendChild(backBtn);
        this.panel.appendChild(header);

        const nameRow = makeEl("div", { style: { display: "flex", gap: "10px", alignItems: "center", marginBottom: "16px" } });
        nameRow.appendChild(makeEl("label", { for: "lobby-name-input", style: { fontSize: "13px", minWidth: "90px" } }, "Your name"));
        const nameInput = makeEl("input", {
            id: "lobby-name-input",
            type: "text",
            "data-testid": "lobby-name-input",
            placeholder: "Commander",
            maxlength: "32",
            value: this._lastName || "Commander",
            style: { ...this._inputStyle(), flex: "1" }
        });
        nameInput.addEventListener("input", () => {
            this._lastName = nameInput.value;
        });
        nameRow.appendChild(nameInput);
        this.panel.appendChild(nameRow);

        const cards = makeEl("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" } });

        const createCard = makeEl("div", {
            style: { background: "#1d2533", padding: "14px", borderRadius: "6px", border: "1px solid #334155" }
        });
        createCard.appendChild(makeEl("h3", { style: { margin: "0 0 8px", fontSize: "15px" } }, "Host a Match"));
        createCard.appendChild(makeEl("p", { style: { margin: "0 0 12px", fontSize: "12px", color: "#94a3b8" } }, "Creates a private room with a 6-character code."));
        const createBtn = makeEl("button", { type: "button", "data-testid": "lobby-create-btn", style: this._buttonStyle(true) }, "Create Lobby");
        createBtn.addEventListener("click", () => {
            this._lastName = nameInput.value.trim() || "Commander";
            this.client.createLobby({ name: this._lastName });
        });
        createCard.appendChild(createBtn);
        cards.appendChild(createCard);

        const joinCard = makeEl("div", {
            style: { background: "#1d2533", padding: "14px", borderRadius: "6px", border: "1px solid #334155" }
        });
        joinCard.appendChild(makeEl("h3", { style: { margin: "0 0 8px", fontSize: "15px" } }, "Join by Code"));
        const codeInput = makeEl("input", {
            type: "text",
            "data-testid": "lobby-code-input",
            placeholder: "ABC-123",
            maxlength: "7",
            style: { ...this._inputStyle(), width: "100%", boxSizing: "border-box", marginBottom: "10px", textTransform: "uppercase", letterSpacing: "2px" }
        });
        codeInput.addEventListener("input", () => {
            codeInput.value = codeInput.value.toUpperCase();
        });
        joinCard.appendChild(codeInput);
        const joinBtn = makeEl("button", { type: "button", "data-testid": "lobby-join-btn", style: this._buttonStyle(false) }, "Join Lobby");
        joinBtn.addEventListener("click", () => {
            this._lastName = nameInput.value.trim() || "Commander";
            this.client.joinLobby(codeInput.value, { name: this._lastName });
        });
        joinCard.appendChild(joinBtn);
        cards.appendChild(joinCard);

        this.panel.appendChild(cards);

        if (this.errorMessage) {
            this.panel.appendChild(makeEl("div", {
                "data-testid": "lobby-error",
                role: "alert",
                style: { marginTop: "12px", padding: "8px 10px", background: "#451a1a", border: "1px solid #ef4444", borderRadius: "4px", fontSize: "13px", color: "#fecaca" }
            }, this.errorMessage));
        }
    }

    _renderRoom(state) {
        const me = state.players.find((p) => p.id === this.client.sessionId) || null;
        const isHost = Boolean(me && state.hostId === me.id);
        const allReady = state.players.length >= 2 && state.players.every((p) => p.ready);

        // Header with formatted lobby code
        const header = makeEl("div", {
            style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "14px", flexWrap: "wrap" }
        });
        const titleWrap = makeEl("div", { style: { display: "flex", alignItems: "center", gap: "10px" } });
        titleWrap.appendChild(makeEl("h2", { style: { margin: "0", fontSize: "18px", color: "#f7c948" } }, "Lobby"));
        const codeBadge = makeEl("span", {
            "data-testid": "lobby-code-display",
            style: { padding: "4px 10px", background: "#0f141c", border: "1px solid #f7c948", borderRadius: "4px", fontFamily: "monospace", fontSize: "16px", fontWeight: "700", letterSpacing: "2px", color: "#fef08a" }
        }, formatLobbyCode(state.code));
        titleWrap.appendChild(codeBadge);
        const copyBtn = makeEl("button", { type: "button", style: this._buttonStyle(false) }, "Copy Code");
        copyBtn.addEventListener("click", () => {
            if (navigator.clipboard?.writeText) navigator.clipboard.writeText(state.code).catch(() => {});
        });
        titleWrap.appendChild(copyBtn);
        header.appendChild(titleWrap);

        const leaveBtn = makeEl("button", { type: "button", "data-testid": "lobby-leave-btn", style: this._buttonStyle(false) }, "Leave Lobby");
        leaveBtn.addEventListener("click", async () => {
            await this.client.leave();
            this.render();
        });
        header.appendChild(leaveBtn);
        this.panel.appendChild(header);

        // Players table
        const playersBox = makeEl("div", {
            "data-testid": "lobby-players",
            style: { display: "flex", flexDirection: "column", gap: "8px", marginBottom: "14px" }
        });
        for (const p of state.players) {
            const isMe = p.id === this.client.sessionId;
            const row = makeEl("div", {
                "data-testid": `lobby-player-${p.id}`,
                style: {
                    display: "grid",
                    gridTemplateColumns: "1.4fr 1fr 1fr 0.7fr 0.8fr",
                    gap: "8px",
                    alignItems: "center",
                    padding: "8px 10px",
                    background: isMe ? "#243044" : "#1d2533",
                    border: p.ready ? "1px solid #22c55e" : "1px solid #334155",
                    borderRadius: "5px"
                }
            });

            const nameCell = makeEl("div", { style: { fontWeight: "600", fontSize: "13px" } }, `${p.name}${p.isHost ? " (Host)" : ""}`);
            row.appendChild(nameCell);

            const factionSel = makeEl("select", {
                "aria-label": `Faction for ${p.name}`,
                "data-testid": isMe ? "lobby-faction-select" : `lobby-faction-${p.id}`,
                disabled: !isMe,
                style: this._inputStyle()
            });
            for (const opt of FACTION_OPTIONS) {
                const o = makeEl("option", { value: opt.value, selected: p.faction === opt.value }, opt.label);
                factionSel.appendChild(o);
            }
            if (isMe) {
                factionSel.addEventListener("change", () => this.client.updatePlayer({ faction: factionSel.value }));
            }
            row.appendChild(factionSel);

            const colorWrap = makeEl("div", { style: { display: "flex", alignItems: "center", gap: "6px" } });
            colorWrap.appendChild(makeEl("span", {
                style: { width: "12px", height: "12px", borderRadius: "2px", background: p.color, display: "inline-block", border: "1px solid rgba(255,255,255,0.4)" }
            }));
            const colorSel = makeEl("select", {
                "aria-label": `Colour for ${p.name}`,
                "data-testid": isMe ? "lobby-color-select" : `lobby-color-${p.id}`,
                disabled: !isMe,
                style: { ...this._inputStyle(), flex: "1" }
            });
            for (const opt of COLOR_OPTIONS) {
                const o = makeEl("option", { value: opt.value, selected: p.color === opt.value }, opt.label);
                colorSel.appendChild(o);
            }
            if (isMe) {
                colorSel.addEventListener("change", () => this.client.updatePlayer({ color: colorSel.value }));
            }
            colorWrap.appendChild(colorSel);
            row.appendChild(colorWrap);

            const teamSel = makeEl("select", {
                "aria-label": `Team for ${p.name}`,
                "data-testid": isMe ? "lobby-team-select" : `lobby-team-${p.id}`,
                disabled: !isMe,
                style: this._inputStyle()
            });
            for (let t = 1; t <= 8; t += 1) {
                const o = makeEl("option", { value: String(t), selected: p.team === t }, `Team ${t}`);
                teamSel.appendChild(o);
            }
            if (isMe) {
                teamSel.addEventListener("change", () => this.client.updatePlayer({ team: Number(teamSel.value) }));
            }
            row.appendChild(teamSel);

            const readyLabel = makeEl("div", {
                style: {
                    fontSize: "12px",
                    fontWeight: "700",
                    textAlign: "right",
                    color: p.ready ? "#4ade80" : "#94a3b8"
                }
            }, p.ready ? "Ready" : "Not ready");
            row.appendChild(readyLabel);

            playersBox.appendChild(row);
        }
        this.panel.appendChild(playersBox);

        // Action row
        const actions = makeEl("div", { style: { display: "flex", gap: "10px", alignItems: "center", marginBottom: "14px" } });
        const readyBtn = makeEl("button", {
            type: "button",
            "data-testid": "lobby-ready-btn",
            style: this._buttonStyle(!me?.ready)
        }, me?.ready ? "Unready" : "Ready");
        readyBtn.addEventListener("click", () => {
            this.client.updatePlayer({ ready: !me?.ready });
        });
        actions.appendChild(readyBtn);

        if (isHost) {
            const startBtn = makeEl("button", {
                type: "button",
                "data-testid": "lobby-start-btn",
                disabled: !allReady || state.status !== "open",
                style: { ...this._buttonStyle(true), opacity: allReady && state.status === "open" ? "1" : "0.45" }
            }, "Start Match");
            startBtn.addEventListener("click", () => this.client.startMatch());
            actions.appendChild(startBtn);
        }

        if (state.status === "started" && state.startedMatch) {
            actions.appendChild(makeEl("span", {
                "data-testid": "lobby-started-banner",
                style: { fontSize: "13px", fontWeight: "700", color: "#4ade80" }
            }, `Match started: ${state.startedMatch.matchId}`));
        }
        this.panel.appendChild(actions);

        // Chat panel
        const chatBox = makeEl("div", {
            style: { background: "#0f141c", border: "1px solid #334155", borderRadius: "6px", padding: "10px" }
        });
        const chatLog = makeEl("div", {
            "data-testid": "lobby-chat-log",
            style: { height: "130px", overflowY: "auto", marginBottom: "8px", fontSize: "12px", display: "flex", flexDirection: "column", gap: "4px" }
        });
        for (const m of state.chat) {
            chatLog.appendChild(makeEl("div", {}, `${m.name}: ${m.text}`));
        }
        chatBox.appendChild(chatLog);

        const chatRow = makeEl("div", { style: { display: "flex", gap: "8px" } });
        const chatInput = makeEl("input", {
            type: "text",
            "data-testid": "lobby-chat-input",
            placeholder: "Type a message...",
            maxlength: "240",
            style: { ...this._inputStyle(), flex: "1" }
        });
        const sendChat = () => {
            const txt = chatInput.value.trim();
            if (!txt) return;
            chatInput.value = "";
            this.client.sendChat(txt);
        };
        chatInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") sendChat();
        });
        const sendBtn = makeEl("button", { type: "button", "data-testid": "lobby-chat-send", style: this._buttonStyle(false) }, "Send");
        sendBtn.addEventListener("click", sendChat);
        chatRow.appendChild(chatInput);
        chatRow.appendChild(sendBtn);
        chatBox.appendChild(chatRow);
        this.panel.appendChild(chatBox);

        if (this.errorMessage) {
            this.panel.appendChild(makeEl("div", {
                "data-testid": "lobby-error",
                role: "alert",
                style: { marginTop: "10px", padding: "8px 10px", background: "#451a1a", border: "1px solid #ef4444", borderRadius: "4px", fontSize: "13px", color: "#fecaca" }
            }, this.errorMessage));
        }
    }

    destroy() {
        this.disposed = true;
        for (const u of this.unsubs) u();
        this.unsubs = [];
        this.root.remove();
    }
}
