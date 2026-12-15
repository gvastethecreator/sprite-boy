# Changelog

## 2026-12-15 — dependency and tooling maintenance

- Updated every direct dependency to its latest stable release, including jsdom 31, jest-dom 8, Vitest 5.1, Vite 8.4, React 19.3, Mediabunny 1.66 and ONNX Runtime Web 1.31.
- Moved the toolchain to Bun 1.4.5 and Node.js 26. jsdom 31 no longer supports Node.js 24.0 to 24.14.
- Removed all supply-chain overrides. The new releases resolve with no audit findings.
- Added an optional Windows tray icon for the dev server (`bun run tray`).
- Failed `:log` scripts now print their output as well as saving it.
- The dev server now listens on this machine only (`127.0.0.1`). To open it from another device, run `bun run dev --host`.
- Added a tab icon to the project site.

## 2026-08-28 — hygiene and docs English

- Bumped in-stack packages: lucide-react, Vite 8.2.2, Vitest 4.1.11, oxlint 1.80.0, and related types.

## 2026-08-15 — public project refresh

- Updated Mediabunny to 1.54.0.
- Standardized video and local-model error messages on English.
- Added public presentation, sponsor, CI, Pages, and runtime proof assets.

## 2026-08-12 — dependency and quality maintenance

- Updated all direct dependencies that `bun outdated` reported.
- Updated supply-chain overrides and regenerated `bun.lock`.
- Pinned `fast-uri`, `nanoid`, `postcss`, and nested Vite to remove three high audit findings.
- Updated third-party notices.
- Kept Bun because scripts, CI, tests, and reproducibility checks require it.