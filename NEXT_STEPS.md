# Next steps

Developers export templates from Figma themselves, so there is no Figma plugin in this plan. The reasons are in [ADR 0001](docs/adr/0001-render-figma-json-at-runtime.md), the proposal in [RFC 0001](docs/rfc/0001-check-templates-before-publish.md).

## Done

- [x] React-free core that reads Figma's JSON (`src/core.ts`)
- [x] `<Template />` for Next 16 / React 19 under SSG, ISR, SSR and CSR
- [x] Demo app and tests, using sample data

## To do, in order

- [ ] **Render one real export.** It must be in Figma's REST format; RFC 0001 shows how to get it without a plugin or Dev Mode.
- [ ] **Add the styles it needs.** Borders, shadows, gradients, rotation, text links and mixed text styles are ignored today. Grid layout is an error.
- [ ] **Make silent problems visible.** An unregistered component renders as an empty box, and an unnamed image gets alt text like "Rectangle 12".
- [ ] **Split `core.ts` into `read()` and `render()`**, so the check and the renderer share the same rules.
- [ ] **Add `msp check`** and run it in CI.
- [ ] **Generate types for `details`.**
- [ ] **Support mobile and desktop.** SSG and ISR pages are built once for all devices, so CSS has to switch between them.
- [ ] **Build the web component** on the same core. Components used there must be custom elements or plain HTML tags.

## If you get Dev Mode

Nothing in this list changes. Dev Mode adds no JSON export. A Dev seat does raise the API limit from 20 requests a month to at least 10 a minute, which helps if CI exports the templates.

The decisions still needed are the open questions in RFC 0001.
