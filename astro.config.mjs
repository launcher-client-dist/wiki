import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import { readFileSync } from "node:fs";

// Old page URLs (a renamed hunt, a retired item) -> where they live now, so old links keep working.
const redirects = JSON.parse(readFileSync(new URL("./src/data/redirects.json", import.meta.url), "utf-8"));

export default defineConfig({
  site: "https://wiki.opengea.tech",
  trailingSlash: "always",
  build: { format: "directory" },
  integrations: [mdx()],
  devToolbar: { enabled: false },
  redirects,
});
