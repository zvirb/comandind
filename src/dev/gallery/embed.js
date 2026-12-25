/**
 * Fills every `<div data-preview="hud">` on a design system page (DS26) with
 * that gallery section, once it scrolls near.
 */
const load = () => import("./index.js");

async function fill(node) {
    try {
        const { mountSection } = await load();
        await mountSection(node, node.dataset.preview);
    } catch (error) {
        node.textContent = "This preview could not be loaded.";
        throw error;
    }
}

const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        fill(target);
    }
}, { rootMargin: "400px" });

document.querySelectorAll("[data-preview]").forEach((node) => observer.observe(node));
