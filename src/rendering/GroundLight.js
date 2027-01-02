/**
 * Night on the ground (M98): a small picture of the light that falls on each place, dark blue where no lamp reaches,
 * nearly white where one does. The ground is drawn in the colours of the day and multiplied with it, so grass in the
 * light of a lamp is green again. Beams of searchlights and headlamps are drawn into the same picture (M99).
 */

import * as PIXI from "pixi.js";

/** Pixels of the screen to one of the picture. Light has no sharp edges, and a small picture costs little. */
const SHRINK = 4;
/** World pixels beyond the screen, for a camera that moves before the picture is shown. */
const PAD = 96;
const BEAM_W = 64;
const BEAM_H = 32;
const VERTS = 4;

/** Two kinds of beam, one above the other: one wide shaft, and two spots that run into one. */
function beamPicture(colors) {
    const data = new Uint8Array(BEAM_W * BEAM_H * 2 * 4);
    const bell = (d, width) => Math.exp(-((d / width) ** 2));
    for (let kind = 0; kind < 2; kind++) {
        const color = colors[kind];
        for (let row = 0; row < BEAM_H; row++) {
            const across = ((row + 0.5) / BEAM_H) * 2 - 1;
            for (let column = 0; column < BEAM_W; column++) {
                const far = (column + 0.5) / BEAM_W;
                const apart = kind === 0 ? 0 : 0.42 * (1 - far);
                const shape = Math.min(1, bell(across - apart, 0.4) + (kind === 0 ? 0 : bell(across + apart, 0.4)));
                const edge = Math.min(1, (1 - Math.abs(across)) * 5);
                const a = shape * edge * (1 - far ** 2.2) * Math.min(1, far * 12);
                const at = ((kind * BEAM_H + row) * BEAM_W + column) * 4;
                data[at] = ((color >> 16) & 255) * a;
                data[at + 1] = ((color >> 8) & 255) * a;
                data[at + 2] = (color & 255) * a;
                data[at + 3] = 255 * a;
            }
        }
    }
    return data;
}

export class GroundLight {
    /** Whether this can run here: tests and old browsers have no graphics card to draw with. */
    static canRun(application) {
        return Boolean(application?.renderer?.render) && Boolean(application.addToLayer)
            && typeof PIXI.RenderTexture?.create === "function" && typeof PIXI.MeshGeometry === "function"
            && typeof PIXI.BufferImageSource === "function";
    }

    /** @param {number[]} beamColors - of a searchlight and of headlamps */
    constructor({ application, camera, tileSize, beamColors }) {
        Object.assign(this, { application, camera, tileSize });
        this.scene = new PIXI.Container();
        this.source = new PIXI.BufferImageSource({
            resource: beamPicture(beamColors), width: BEAM_W, height: BEAM_H * 2, format: "rgba8unorm", scaleMode: "linear",
            addressMode: "clamp-to-edge", alphaMode: "premultiplied-alpha"
        });
        this.beamTexture = new PIXI.Texture({ source: this.source });
        this.quads = 0;
        this._makeRoom(256);
        this.target = null;
        this.sprite = new PIXI.Sprite({ texture: PIXI.Texture.EMPTY, eventMode: "none" });
        this.sprite.blendMode = "multiply";
        this.sprite.zIndex = 1e9; // over all that lies flat; what stands up has a tint of its own
        this.sprite.visible = false;
        application.addToLayer(this.sprite, "buildings");
    }

    _makeRoom(quads) {
        const indices = new Uint32Array(quads * 6);
        for (let i = 0; i < quads; i++) indices.set([0, 1, 2, 0, 2, 3].map((v) => v + i * VERTS), i * 6);
        const geometry = new PIXI.MeshGeometry({
            positions: new Float32Array(quads * VERTS * 2), uvs: new Float32Array(quads * VERTS * 2), indices
        });
        if (this.geometry) {
            geometry.positions.set(this.geometry.positions);
            geometry.uvs.set(this.geometry.uvs);
            this.mesh.geometry = geometry;
            this.geometry.destroy();
        } else {
            this.mesh = this.scene.addChild(new PIXI.Mesh({ geometry, texture: this.beamTexture }));
        }
        this.geometry = geometry;
        this.room = quads;
    }

    startBeams() {
        this.quads = 0;
    }

    /**
     * A fan from `castFan`, drawn flat on the land.
     * @param {number} kind - 0 searchlight, 1 headlamps
     * @param {number} near - width of the lamp, in world pixels, so that a fan doesn't start in a point
     */
    addBeam(x, y, fan, reach, kind, near) {
        const first = fan[0].start;
        const spread = fan.at(-1).end - first;
        const middle = first + spread / 2;
        const side = [-Math.sin(middle), Math.cos(middle)];
        for (const { start, end, lit } of fan) {
            for (const [from, to] of lit) {
                if (this.quads === this.room) this._makeRoom(this.room * 2);
                const at = this.quads++ * VERTS * 2;
                const { positions, uvs } = this.geometry;
                [[start, from], [start, to], [end, to], [end, from]].forEach(([angle, far], i) => {
                    const across = (angle - first) / spread;
                    const shift = (across - 0.5) * near;
                    positions[at + i * 2] = x + Math.cos(angle) * far * this.tileSize + side[0] * shift;
                    positions[at + i * 2 + 1] = y + Math.sin(angle) * far * this.tileSize + side[1] * shift;
                    uvs[at + i * 2] = far / reach;
                    uvs[at + i * 2 + 1] = (kind + Math.min(0.97, Math.max(0.03, across))) / 2;
                });
            }
        }
    }

    /** @param {number} dark - the colour of the night, which the ground is multiplied with where no lamp shines */
    show(dark, strength) {
        const { camera, geometry } = this;
        const scale = camera.scale || 1;
        const width = camera.screenWidth / scale + PAD * 2;
        const height = camera.screenHeight / scale + PAD * 2;
        const columns = Math.max(1, Math.ceil((width * scale) / SHRINK));
        const rows = Math.max(1, Math.ceil((height * scale) / SHRINK));
        if (this.target?.width !== columns || this.target?.height !== rows) {
            this.sprite.texture = PIXI.Texture.EMPTY;
            this.target?.destroy(true);
            this.target = PIXI.RenderTexture.create({ width: columns, height: rows, scaleMode: "linear" });
            this.sprite.texture = this.target;
        }
        const used = this.quads * VERTS * 2;
        geometry.positions.fill(0, used);
        geometry.getBuffer("aPosition").update();
        geometry.getBuffer("aUV").update();
        this.mesh.visible = this.quads > 0;
        this.mesh.alpha = strength;
        const [sx, sy] = [columns / width, rows / height];
        const [left, top] = [camera.x - PAD, camera.y - PAD];
        this.application.renderer.render({
            container: this.scene, target: this.target, clear: true, clearColor: dark,
            transform: new PIXI.Matrix(sx, 0, 0, sy, -left * sx, -top * sy)
        });
        this.sprite.position.set(left, top);
        this.sprite.setSize(width, height);
        this.sprite.visible = true;
    }

    hide() {
        this.sprite.visible = false;
    }

    destroy() {
        this.sprite.parent?.removeChild(this.sprite);
        this.sprite.destroy();
        this.target?.destroy(true);
        this.scene.destroy({ children: true });
        this.geometry.destroy();
        this.beamTexture.destroy(false);
        this.source.destroy();
    }
}
