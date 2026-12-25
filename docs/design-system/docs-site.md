# DS26 Design system docs site

**Status: approved by Markus.** Signed off on 26 December 2026.

These pages are built into the game's own files, at `/design-system/`. Pages about something you can see show it working, taken from the component gallery (`DS25`).

## 1. Where to see it

| Where | Address |
|---|---|
| While developing (`npm start`) | `http://localhost:3000/design-system/` |
| After `npm run build` | `dist/design-system/index.html`, served with the game |

## 2. How it is made

```text
docs/design-system/*.md --+
                          +--> npm run build --> dist/design-system/
Component gallery --------+
```

- The Markdown files stay the only source. Nobody edits the site.
- `README.md` becomes the front page, and gives the order of the menu and each page's status.
- The site uses the game's own theme, so it changes when the tokens do.
- A new page in this folder appears on the site by itself, last in the menu until it is in the README table.
- Previews load when they scroll near, so a page opens fast.

## 3. Writing a page

- Start with `# DSnn Title` and a status line that says draft or approved.
- To show a live preview, put this on its own line, with a section id from `DS25`:

```md
<!-- preview: controls -->
```

- A link to another page is a normal Markdown link to its file: `[Motion](motion.md)`.
- An unknown section id, or a link to a page that isn't there, stops the build with a message.

## 4. Publishing

The site ships wherever the game ships. This row doesn't put anything online by itself: the first public release is a `Release` row and stays Markus's decision.
