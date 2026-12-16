import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const isMobile = mode === "mobile";
  const androidArt = process.env.HIYORI_ANDROID === "1";
  return {
    plugins: [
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
      rollupOptions: {
        input: path.resolve(__dirname, "index.html"),
        output: {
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
