import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgVersion = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "package.json"), "utf8"),
).version;

// Preserve runtime-copied classic data/*.js scripts in index.html across Vite builds
// without triggering "<script src='data/...'> can't be bundled without type='module'" warnings.
function externalDataScriptsPlugin() {
  let savedScripts = [];
  const PLACEHOLDER = "<!-- HIYORI_EXTERNAL_DATA_SCRIPTS -->";
  const SCRIPT_RE = /^[ \t]*<script\b[^>]*\bsrc="data\/[^"]+"[^>]*><\/script>[ \t]*\r?\n?/gm;
  return [
    {
      name: "hiyori-external-data-scripts-pre",
      apply: "build",
      transformIndexHtml: {
        order: "pre",
        handler(html) {
          savedScripts = [];
          let inserted = false;
          return html.replace(SCRIPT_RE, (match) => {
            savedScripts.push(match.trim());
            if (!inserted) {
              inserted = true;
              return `    ${PLACEHOLDER}\n`;
            }
            return "";
          });
        },
      },
    },
    {
      name: "hiyori-external-data-scripts-post",
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler(html) {
          if (!savedScripts.length || !html.includes(PLACEHOLDER)) return html;
          return html.replace(PLACEHOLDER, savedScripts.join("\n    "));
        },
      },
    },
  ];
}

export default defineConfig(({ mode }) => {
  const isMobile = mode === "mobile";
  const androidArt = process.env.HIYORI_ANDROID === "1";
  return {
    plugins: [
      externalDataScriptsPlugin(),
      vue({
        template: {
          transformAssetUrls: false,
        },
      }),
    ],
    base: "./",
    publicDir: false,
    define: {
      ANDROID_ART: JSON.stringify(androidArt),
      __HIYORI_VERSION__: JSON.stringify(pkgVersion),
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
        "@assets": path.resolve(__dirname, "assets"),
        "@styles": path.resolve(
          __dirname,
          isMobile ? "src/styles/mobile.scss" : "src/styles/desktop.scss",
        ),
        [path.resolve(__dirname, "scripts/sqlite.cjs")]: path.resolve(
          __dirname,
          "mobile/sqlite.js",
        ),
      },
    },
    css: {
      preprocessorOptions: {
        scss: {
          loadPaths: [path.resolve(__dirname, "src/styles")],
        },
      },
    },
    build: {
      outDir: isMobile ? "dist-mobile-vite" : "dist-web",
      assetsDir: "app",
      emptyOutDir: true,
      target: "chrome105",
      assetsInlineLimit: 0,
      // Lazy N4/N3/N2 course packs and pitch dataset are intentionally split into
      // offline async chunks (~0.8–2.2 MB each); cold-start entry budget (< 1.8 MB)
      // is strictly enforced by tests/bundle-budget.cjs.
      chunkSizeWarningLimit: 2400,
      modulePreload: isMobile ? { polyfill: false } : true,
      rollupOptions: {
        input: path.resolve(__dirname, "index.html"),
        output: {
          chunkFileNames: "app/[name]-[hash].js",
          manualChunks(id) {
            const norm = id.replace(/\\/g, "/");
            if (
              norm.includes("/node_modules/vue/") ||
              norm.includes("/node_modules/@vue/") ||
              norm.includes("/node_modules/pinia/") ||
              norm.includes("/node_modules/vue-router/")
            ) {
              return "vendor-vue";
            }
            if (norm.includes("/src/data/pitch.json")) {
              return "pitch-data";
            }
            if (
              norm.includes("/src/domain/grammarGuide/") ||
              norm.includes("/src/domain/grammarHighlight.ts") ||
              norm.includes("/src/domain/lessonGrammarMap.ts") ||
              norm.includes("/src/domain/levels/n5/")
            ) {
              return "grammar-guide";
            }
            if (norm.includes("/src/domain/levels/shared/")) {
              return "level-shared";
            }
            if (
              /\/src\/domain\/levels\/n4\/(pack\.ts|types\.ts|highlightRules\.ts|units\/|grammar\/|reviews\/)/.test(
                norm,
              )
            ) {
              return "level-n4";
            }
            if (
              /\/src\/domain\/levels\/n3\/(pack\.ts|highlightRules\.ts|units\/|grammar\/|reviews\/)/.test(
                norm,
              )
            ) {
              return "level-n3";
            }
            if (
              /\/src\/domain\/levels\/n2\/(pack\.ts|highlightRules\.ts|units\/|grammar\/|reviews\/)/.test(
                norm,
              )
            ) {
              return "level-n2";
            }
            return undefined;
          },
          assetFileNames: (info) =>
            /\.(svg|jpg|jpeg|png|webp)$/i.test(info.names?.[0] || "")
              ? "app/[name][extname]"
              : "app/[name]-[hash][extname]",
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/api": "http://127.0.0.1:5286",
        "/assets/voices": "http://127.0.0.1:5286",
      },
    },
  };
});
