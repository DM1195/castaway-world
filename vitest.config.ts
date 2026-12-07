import { defineConfig } from "vitest/config";

// Each test file starts its own in-memory PGlite (WebAssembly). With every file running in parallel, the first
// database in a file can take more than the default 5 s to start, so tests get 30 s. JSX compiles with React's
// automatic runtime, so tests can render a puzzle's Demo.tsx (tsconfig keeps JSX for Next.js). A puzzle's
// styles.module.css keeps its plain class names in tests, so rendered boards can be checked by class. Tests under private/ run here and never ship.
export default defineConfig({ oxc: { jsx: { runtime: "automatic" } }, test: { include: ["tests/**/*.test.ts", "private/**/*.test.ts"], css: { include: [/\.module\.css$/], modules: { classNameStrategy: "non-scoped" } }, environment: "node", testTimeout: 30_000 } });
