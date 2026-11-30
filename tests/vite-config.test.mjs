import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { resolveConfig } from "vite";

test("Vite 7 receives Start's browser and custom server build entries", async () => {
  const config = await resolveConfig({}, "build", "production");

  assert.deepEqual(config.environments.client?.build.rollupOptions.input, {
    index: "virtual:tanstack-start-client-entry",
  });
  assert.equal(
    config.environments.ssr?.build.rollupOptions.input,
    fileURLToPath(new URL("../src/server.ts", import.meta.url)),
  );
});