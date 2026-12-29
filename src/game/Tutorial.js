import { roleOf } from "../data/capabilities.js";
import { BuildingComponent, UnitComponent } from "../ecs/Component.js";
import { HarvesterComponent } from "../ecs/ResourceComponents.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { standingLinks } from "../ecs/economy/NetworkLines.js";

export function tutorialLaunch(resources) {
    return {
        tutorial: true, mapName: "Field training", seed: 5, biome: "temperate", waterMode: "land", speed: 1,
        playerCount: 2, players: [{ faction: "factionA", isHuman: true }],
        startingResources: { ...resources, food: 90, steel: 220, concrete: 180, copper: 75, diesel: 50, "dirty-energy": 60 }
    };
}

const lessons = [
    ["pan", "Move the camera", "Pan with the arrow keys or move the pointer to the edge of the screen."],
    ["zoom", "Zoom in or out", "Scroll the mouse wheel over your vehicles to change the view."],
    ["hq", "Establish headquarters", "Select the builder vehicle and choose Unpack on open ground to establish a Sector Command Post."],
    ["mine", "Open a mine", "Select the mobile mine and choose Steel in its orders. It will drive there and unpack."],
    ["power", "Generate power", "Build a Coal Power Station near headquarters. When it is ready, place it on clear ground."],
    ["refinery", "Refine Cherenkovite", "Build and place a refinery inside the power plant’s yellow coverage. Press O to check coverage."],
    ["crystal", "Harvest Blueglass", "The Works provides a harvester. Watch it gather blue Cherenkovite or send it to a blue field. Keep infantry clear."],
    ["factory", "Build a vehicle factory", "Place a vehicle factory in the yellow power area (O). Tier 2 research is already complete for this exercise."],
    ["line", "Extend the grid", "Build two substations several tiles apart, one near the plant. Choose Power line and connect them."],
    ["barracks", "Build barracks", "Place a Nissen Hut Camp within reach of power to train infantry."],
    ["soldier", "Train a soldier", "Order rifle infantry at the barracks and wait for the soldier to emerge."],
    ["vehicle", "Train a vehicle", "Order a scout at the vehicle factory and wait for it to roll out."],
    ["pause", "Pause and save", "Press Esc to open the pause menu. You can save there. Resume to finish training."]
];

export class Tutorial {
    constructor(camera, completed = []) {
        this.done = new Set(completed);
        this.start = { x: camera.x, y: camera.y, scale: camera.scale };
        this.card = document.createElement("aside");
        this.card.className = "field-training";
        this.card.setAttribute("role", "status");
        this.card.style.cssText = "position:fixed;bottom:6%;left:50%;transform:translateX(-50%);width:min(440px,48vw);z-index:20;pointer-events:none;background:var(--hud-surface-sunken);color:var(--hud-ink-primary);border-left:4px solid var(--hud-accent);padding:12px 16px;font:15px/1.4 var(--font-ui,sans-serif);box-shadow:0 4px 18px #0006";
        document.body.append(this.card);
        this.render();
    }

    render() {
        const index = lessons.findIndex(([key]) => !this.done.has(key));
        if (index < 0 || index === this.index) return;
        this.index = index;
        const [, title, hint] = lessons[index];
        const label = document.createElement("strong");
        label.style.cssText = "display:block;color:var(--hud-accent);margin-bottom:4px";
        label.textContent = `Training ${index + 1}/${lessons.length} · ${title}`;
        this.card.replaceChildren(label, hint);
    }

    update({ world, services: { camera, gameData }, playerId, playerFaction }) {
        if (Math.hypot(camera.x - this.start.x, camera.y - this.start.y) > 24) this.done.add("pan");
        if (Math.abs(camera.scale - this.start.scale) > 0.01) this.done.add("zoom");
        // Check the world a few times per second, even when several ticks run per frame.
        if (world.tick % 5 !== 0 && !this.done.has("pause")) {
            this.render();
            return false;
        }
        for (const entity of world.entities) {
            if (!entity.active || entity.destroyed) continue;
            const building = entity.getComponent(BuildingComponent);
            const unit = entity.getComponent(UnitComponent);
            const owner = building || unit;
            if (!owner || (owner.playerId ?? owner.faction) !== playerId) continue;
            if (building && !building.constructing && !building.selling) {
                const role = roleOf(building.buildingType, gameData.buildings, playerFaction, "buildings");
                if (["hq", "power", "refinery", "factory", "barracks"].includes(role)) this.done.add(role);
            }
            if (!unit) continue;
            const mine = entity.getComponent(MobileMineComponent);
            if (mine?.unpacked && mine.unitType !== "oil-rig") this.done.add("mine");
            const cargo = entity.getComponent(HarvesterComponent);
            if (cargo?.lastDeliveredType === "crystal" || (cargo?.currentLoad > 0 && cargo.carriedResourceType === "crystal")) this.done.add("crystal");
            const role = roleOf(unit.unitType, gameData.units, playerFaction, "units");
            if (role === "rifle") this.done.add("soldier");
            if (role === "scout") this.done.add("vehicle");
        }
        if (!this.done.has("line") && standingLinks(world, playerId, "power-line").length) this.done.add("line");
        this.render();
        return lessons.every(([key]) => this.done.has(key));
    }

    openedMenu() {
        if (lessons[this.index]?.[0] === "pause") this.done.add("pause");
    }

    destroy() {
        this.card.remove();
    }
}
