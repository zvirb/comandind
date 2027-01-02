import { cameraScroll } from "../cameraScroll.js";

test("menus stop edge drift without cancelling held keys, blur and teardown clear both", () => {
    const canvas = document.body.appendChild(document.createElement("canvas"));
    const panel = document.body.appendChild(document.createElement("aside"));
    const camera = { x: 42, targetX: 20, velocity: { x: 0, y: 0 }, getEffectiveEdgeSpeed: () => 5, edgeScrollMarginPx: 16 };
    const input = cameraScroll(camera, canvas);
    const move = (node, x) => node.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x, clientY: 100 }));
    move(canvas, 15);
    expect(camera.velocity.x).toBe(-5);
    move(panel, 2);
    expect(camera.velocity.x).toBe(0);
    expect(camera.targetX).toBe(42);
    move(panel, 1);
    expect(camera.velocity.x).toBe(-5);
    input.key("x", 10);
    move(panel, 10);
    expect(camera.velocity.x).toBe(10);
    window.dispatchEvent(new Event("blur"));
    expect(camera.velocity.x).toBe(0);
    input.destroy();
    move(canvas, 1);
    expect(camera.velocity.x).toBe(0);
    canvas.remove();
    panel.remove();
});

test("behind an open menu the edges don't move the map", () => {
    const camera = { x: 42, targetX: 42, velocity: { x: 0, y: 0 }, getEffectiveEdgeSpeed: () => 5, edgeScrollMarginPx: 16 };
    let menuOpen = true;
    const input = cameraScroll(camera, null, window, () => menuOpen);
    const toEdge = () => document.body.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 0, clientY: 100 }));
    toEdge();
    expect(camera.velocity.x).toBe(0);
    menuOpen = false;
    toEdge();
    expect(camera.velocity.x).toBe(-5);
    input.destroy();
});
