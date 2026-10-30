/**
 * True inside the coverage gate, which sets this flag in `scripts/studio-quality-policy.mjs`.
 * V8 coverage instrumentation slows the code several times over, so wall-clock checks are
 * skipped there. `bun run test` and the unit and contract gates still enforce them.
 */
export const COVERAGE_RUN = process.env.SPRITE_BOY_COVERAGE_RUN === "1";
