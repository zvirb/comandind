/** DS05 spacing, border, radius and elevation tokens, and the DS09 HUD layout. */
export const SPACE = Object.freeze({ 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 12: 48 });

export const RADIUS = Object.freeze({ none: "0px", sm: "2px", md: "4px", pill: "9999px" });

export const BORDER = Object.freeze({ hairline: "1px", panel: "2px", focus: "2px" });

export const SHADOW = Object.freeze({
    hud: "-2px 0 8px rgba(8, 10, 14, 0.45)",
    float: "0 4px 12px rgba(8, 10, 14, 0.55)",
    modal: "0 12px 32px rgba(8, 10, 14, 0.70)",
    alert: "0 6px 20px rgba(8, 10, 14, 0.65)",
    well: "inset 0 1px 3px rgba(0, 0, 0, 0.55)"
});

export const LAYER = Object.freeze({ world: 0, overlay: 10, hud: 20, float: 30, modal: 40, alert: 50 });

/** DS22: the root font size, and so every rem, is multiplied by one of these. */
export const UI_SCALES = Object.freeze([1, 1.125, 1.25]);

export const BUILD_TABS = Object.freeze([
    Object.freeze({ id: "base", label: "Base", hotkey: "F1" }),
    Object.freeze({ id: "defence", label: "Def", hotkey: "F2" }),
    Object.freeze({ id: "infantry", label: "Inf", hotkey: "F3" }),
    Object.freeze({ id: "vehicle", label: "Veh", hotkey: "F4" }),
    Object.freeze({ id: "air", label: "Air", hotkey: "F5" })
]);

const CAMEO_COLUMNS = 3;
/** Rows of build tiles that fit without scrolling in any window: room for the 13 vehicles. */
const CAMEO_ROWS = 5;
const rect = (x, y, width, height) => ({ x, y, width, height });

/**
 * Where every HUD block goes for a window size and UI scale (DS09). All values
 * are whole CSS pixels. `world` is the part of the screen the HUD never covers,
 * which edge scroll and the camera clamp use (DS19).
 */
export function hudLayout(width, height, scale = 1) {
    const px = (n) => Math.round(n * scale);
    const gap = px(SPACE[1]);
    const pad = px(SPACE[3]);
    const row = px(SPACE[2]);

    const topBar = rect(0, 0, width, px(40));
    const sidebarWidth = px(width >= 1600 ? 268 : 240);
    const sidebar = rect(width - sidebarWidth, topBar.height, sidebarWidth, height - topBar.height);
    const world = rect(0, topBar.height, sidebar.x, sidebar.height);

    // Sidebar, top to bottom: minimap, base tools, build tabs, build grid.
    const inner = sidebarWidth - 2 * pad;
    const mapSize = Math.min(inner, Math.round(height * 0.3));
    const minimap = rect(sidebar.x + Math.round((sidebarWidth - mapSize) / 2), sidebar.y + pad, mapSize, mapSize);
    const tools = rect(sidebar.x + pad, minimap.y + mapSize + row, inner, px(32));
    const tabs = rect(tools.x, tools.y + tools.height + row, inner, px(28));
    const gridTop = tabs.y + tabs.height + row;
    const grid = rect(tools.x, gridTop, inner, height - pad - gridTop);

    const cameoWidth = Math.floor((inner - (CAMEO_COLUMNS - 1) * gap) / CAMEO_COLUMNS);
    const cameoHeight = Math.min(Math.round(cameoWidth * 0.75), Math.floor((grid.height + gap) / CAMEO_ROWS) - gap);
    const cameo = {
        width: cameoWidth, height: cameoHeight, gap, columns: CAMEO_COLUMNS,
        rows: Math.floor((grid.height + gap) / (cameoHeight + gap))
    };

    // Floating over the world: selection and orders bottom centre, alerts top left.
    const panelWidth = Math.min(px(600), world.width - 2 * pad);
    const panelHeight = px(116);
    const selection = rect(Math.round((world.width - panelWidth) / 2), height - pad - panelHeight, panelWidth, panelHeight);
    const alerts = rect(pad, topBar.height + pad, Math.min(px(320), world.width - 2 * pad), px(4 * 40 + 3 * 4));
    // Top centre, moved right when the alert list is in the way.
    const bannerLeft = alerts.x + alerts.width + pad;
    const bannerWidth = Math.min(px(480), world.width - pad - bannerLeft);
    const banner = rect(Math.max(bannerLeft, Math.round((world.width - bannerWidth) / 2)), alerts.y, bannerWidth, px(56));

    return { width, height, scale, topBar, sidebar, world, minimap, tools, tabs, grid, cameo, selection, alerts, banner };
}
