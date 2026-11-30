import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { resolveConfig } from "vite";

test("Vite 7 receives Start's browser and custom server build entries", async () => {
  let nitro;
  const config = await resolveConfig({
    plugins: [{
      name: "capture-publication-renderer",
      nitro: { setup(instance) { nitro = instance; } },
    }],
  }, "build", "production");

  assert.deepEqual(config.environments.client?.build.rollupOptions.input, {
    index: "virtual:tanstack-start-client-entry",
  });
  assert.equal(
    config.environments.ssr?.build.rollupOptions.input,
    fileURLToPath(new URL("../src/server.ts", import.meta.url)),
  );
  assert.ok(nitro, "Nitro must be configured for publication");
  assert.equal(nitro.options.renderer?.template, undefined);
  assert.match(nitro.options.renderer?.handler ?? "", /ssr-renderer/);
});