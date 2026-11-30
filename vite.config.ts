// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mergeConfig, type BuildOptions, type Plugin } from "vite";

// Recent Start releases write rolldownOptions, but Vite 7 builds with Rollup.
// Bridge the generated options after environment configuration so both the
// browser entry and the custom SSR entry remain managed by Start.
const startVite7Compatibility: Plugin = {
  name: "start-vite7-build-options",
  enforce: "post",
  config: {
    order: "pre",
    handler(config) {
      // Nitro initializes before configEnvironment. Give it Start's entries
      // now, and prevent it from treating the root HTML as the app renderer.
      const environments = Object.fromEntries(
        Object.entries(config.environments ?? {}).map(([name, environment]) => {
          const build = environment.build as
            | (BuildOptions & { rolldownOptions?: BuildOptions["rollupOptions"] })
            | undefined;
          return [name, build?.rolldownOptions ? {
            build: {
              rollupOptions: mergeConfig(build.rollupOptions ?? {}, build.rolldownOptions),
            },
          } : {}];
        }),
      );
      return { environments, nitro: { renderer: false } };
    },
  },
  configEnvironment(_name, environment) {
    const build = environment.build as
      | (BuildOptions & { rolldownOptions?: BuildOptions["rollupOptions"] })
      | undefined;
    if (!build?.rolldownOptions) return;
    return {
      build: {
        rollupOptions: mergeConfig(build.rollupOptions ?? {}, build.rolldownOptions),
      },
    };
  },
};

export default defineConfig({
  plugins: [startVite7Compatibility],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
