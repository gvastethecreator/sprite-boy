# Working on Sprite Boy

Use the pinned Bun version and Node 26. Run `bun install --frozen-lockfile --ignore-scripts` once. Start with `bun run dev`. Use the same origin for tests that reopen a saved project.

## Engine

Import operations from `core/engine/index.ts`. The engine has no React, component, context or hook dependency. It works on project snapshots and explicit repositories. Some operations require browser APIs. The grid client uses a module worker. Raster export uses a canvas and GIF encoding needs a browser document.

- Slice with `createGridProcessingClient` and a grid recipe. The input pixel buffer transfers to the worker. Cancel active work through its abort signal. Use the geometry and processing modules for individual steps.
- Compose with `openCompositionFromSource` and render a projection through `compositeScene`.
- Use `startSequence(store, regionIds, name, fps)`, `setPlayback` and `reel`. Call `addBox` with a region id and pixel bounds.
- Resolve pixels with `resolveGridRegionBlob` or `resolveGridExportBundle`. Supply an artifact writer to `createGridExportPort`. Use `animationText` for JSON and engine integrations. Pass an async frame renderer to `encodeGif`.
- Keep the JSON codec, legacy file loader and portable package format distinct. The project graph references assets by id. A portable package includes the bytes.

## Interface

`components/layout/AppLayout.tsx` owns navigation and sessions. `Desk.tsx` and `desk.css` render the sheet and frame strip. Keep deep links in `core/studio/laneRegistry.ts`. Put UI operations in the feature panels and share algorithms through the engine.

Use the components and semantic tokens in `the-kit/` for the interface. The registry files use Lucide, the bundled Graphite palette and the CSS animation engine. Keep the license and notices with them. Sprite Boy owns the canvas, frame strip, gestures and project state.

## Check a change

Run `bun run check` and the affected tests with `bun run test tests/path/to/file.test.ts`. The complete CI command is `bun scripts/studio-gates.mjs --gate all`. It needs Chrome and runs the suite with coverage, checks timing separately and exercises the production build. Build with `bun run build`.

For file changes, open a project made by the previous version. Compare decoded ZIP entries including the manifest at equal revision and compare the animation exports. For UI changes, try the sample at desktop and 390 px, then reload and reopen the saved project. Keep test output out of Git. The static guide in `docs/` is served by Pages.
