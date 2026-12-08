import { build } from "esbuild";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const projectRoot = resolve(import.meta.dirname, "..");
const testDir = join(projectRoot, "test-node");
const outDir = await mkdtemp(join(tmpdir(), "plugin-load-monitor-unit-"));

try {
  const entries = (await readdir(testDir))
    .filter((name) => name.endsWith(".test.ts"))
    .map((name) => join(testDir, name));

  if (!entries.length) {
    console.error("No unit tests found in test-node/");
    process.exit(1);
  }

  await build({
    entryPoints: entries,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outdir: outDir,
    outExtension: { ".js": ".mjs" },
    sourcemap: "inline",
    logLevel: "warning",
  });

  const testFiles = (await readdir(outDir))
    .filter((name) => name.endsWith(".mjs"))
    .map((name) => join(outDir, name));

  const result = spawnSync(process.execPath, ["--test", ...testFiles], {
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
} finally {
  await rm(outDir, { recursive: true, force: true });
}
