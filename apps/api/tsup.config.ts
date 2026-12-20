import { defineConfig } from "tsup";

export default defineConfig({
  // API server and background worker.
  entry: ["src/server.ts", "src/worker.ts"],
  outDir: "dist",
  format: ["esm"],
  target: "node22",
  platform: "node",
  clean: true,
  sourcemap: true,
  splitting: false,
  bundle: true,
  dts: false,
  // Workspace packages (relative imports) are bundled; npm dependencies are loaded from
  // node_modules at runtime. Bundling CommonJS deps into ESM breaks their require() calls.
  skipNodeModulesBundle: true,
});
