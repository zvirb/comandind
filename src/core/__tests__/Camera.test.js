import { Camera } from "../Camera.js";

test("reset returns the stage to the origin at normal zoom", () => {
    const stage = { x: 0, y: 0, scale: { x: 1, y: 1 } };
    const camera = new Camera(stage, 800, 600);
    camera.setPosition(300, 200);
    camera.zoomToPoint(1.5, 100, 100);
    camera.velocity.x = 10;
    camera.reset();
    expect(stage.x).toBeCloseTo(0);
    expect(stage.y).toBeCloseTo(0);
    expect(stage.scale).toEqual({ x: 1, y: 1 });
    camera.update(1 / 60);
    expect(stage.x).toBeCloseTo(0);
});
