import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const output = new URL("../public/maplibre/", import.meta.url);

async function prepareWorkerFile(source, name) {
  const destination = new URL(name, output);
  const contents = await readFile(require.resolve(source));
  const current = await readFile(destination).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });

  // Avoid rewriting a file the running dev server may be reading on Windows.
  if (!current?.equals(contents)) await writeFile(destination, contents);
}

await mkdir(output, { recursive: true });
await Promise.all([
  prepareWorkerFile("maplibre-gl/dist/maplibre-gl-worker.mjs", "worker.mjs"),
  prepareWorkerFile(
    "maplibre-gl/dist/maplibre-gl-worker.mjs.map",
    "maplibre-gl-worker.mjs.map",
  ),
]);
