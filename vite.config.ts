import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { defineConfig, loadEnv, type Plugin } from "vite";

const PAGES_BASE = "/sprite-boy/";
const PAGES_SITE_URL = "https://gvastethecreator.github.io/sprite-boy/";
const DEFAULT_SITE_URL = "https://sprite-boy.gvaste.dev/";
const ORT_JSEP_WASM_BIN = "ort-wasm-jsep.bin";
const ORT_JSEP_WASM_URL_RE =
  /new URL\(\s*"ort-wasm-simd-threaded\.jsep\.wasm"\s*,\s*import\.meta\.url\s*\)\.href/g;

function normalizeBase(value: string): string {
  if (!value || value === "/") {
    return "/";
  }
  return `/${value.replace(/^\/+|\/+$/g, "")}/`;
}

function normalizeSiteUrl(value: string): string {
  return value.endsWith("/") ? value : `${value}/`;
}

function readCliBaseArg(argv: readonly string[]): string | undefined {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--base" && i + 1 < argv.length) {
      return argv[i + 1];
    }
    if (arg.startsWith("--base=")) {
      return arg.slice("--base=".length);
    }
  }
  return undefined;
}

function stripOrtJsepWasmAssetPlugin(enabled: boolean): Plugin {
  return {
    name: "sprite-boy-strip-ort-jsep-wasm-asset",
    enforce: "pre",
    transform(code, id) {
      if (!enabled) {
        return null;
      }
      const normalized = id.replaceAll("\\", "/").split("?")[0];
      if (!normalized.endsWith("/onnxruntime-web/dist/ort.all.bundle.min.mjs")) {
        return null;
      }
      if (!ORT_JSEP_WASM_URL_RE.test(code)) {
        return null;
      }
      ORT_JSEP_WASM_URL_RE.lastIndex = 0;
      return {
        code: code.replace(ORT_JSEP_WASM_URL_RE, '""'),
        map: null,
      };
    },
  };
}

function siteDistributionPlugin(compressOrtJsepWasm: boolean): Plugin {
  const rootDir = import.meta.dirname;
  let resolvedBase = "/";
  let resolvedOutDir = path.resolve(rootDir, "dist");
  let siteUrl = DEFAULT_SITE_URL;
  let isBuild = false;

  return {
    name: "sprite-boy-site-distribution",
    configResolved(config) {
      isBuild = config.command === "build";
      resolvedBase = config.base;
      resolvedOutDir = path.resolve(config.root, config.build.outDir);
      const isPagesBuild = resolvedBase === PAGES_BASE || process.env.GITHUB_PAGES === "true";
      siteUrl = normalizeSiteUrl(
        process.env.SITE_URL ?? (isPagesBuild ? PAGES_SITE_URL : DEFAULT_SITE_URL),
      );
    },
    transformIndexHtml(html) {
      return html.replaceAll("%SITE_URL%", siteUrl);
    },
    writeBundle(options, bundle) {
        const index = bundle["index.html"];
        if (!index || index.type !== "asset" || typeof index.source !== "string")
          throw new Error("Missing index.html");
        const es = index.source
          .replace('lang="en"', 'lang="es"')
          .replace(/<script>[^<]*navigator\.languages[^<]*<\/script>/, "")
          .replace(
            /<(?:meta|link|title)\s[^>]*data-es="([^"]+)"[^>]*>(?:[^<]*<\/title>)?/g,
            (tag: string, text: string) =>
              tag.startsWith("<title")
                ? tag.replace(/>[^<]*</, ">" + text + "<")
                : tag.replace(/(content|href)="[^"]*"/, '$1="' + text + '"'),
          );
        const dir = path.join(options.dir ?? "dist", "es");
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "index.html"), es);
      },
    closeBundle() {
      if (!isBuild) return;
      const spanish = "sprite-boy-studio-es.png";
      const images = path.join(resolvedOutDir, "assets");
      fs.mkdirSync(images, {recursive:true});
      fs.copyFileSync(path.join(rootDir, "docs", "assets", spanish),path.join(images,spanish));
      if (resolvedBase === PAGES_BASE) {
        return;
      }
      const docsDir = path.resolve(rootDir, "docs");
      const guideDir = path.join(resolvedOutDir, "guide");
      fs.cpSync(docsDir, guideDir, { recursive: true, force: true });

      for(const file of ["index.html","es/index.html"]) {
      const guideIndexPath = path.join(guideDir, file);
      if (fs.existsSync(guideIndexPath)) {
        const guideHtml = fs.readFileSync(guideIndexPath, "utf8");
        fs.writeFileSync(guideIndexPath, guideHtml.replaceAll(PAGES_SITE_URL, siteUrl), "utf8");
      }

      }
      const ogSource = path.join(docsDir, "assets", "sprite-boy-studio.png");
      const ogDestDir = path.join(resolvedOutDir, "assets");
      fs.mkdirSync(ogDestDir, { recursive: true });
      fs.copyFileSync(ogSource, path.join(ogDestDir, "sprite-boy-studio.png"));

      if (compressOrtJsepWasm) {
        const jsepSource = path.resolve(
          rootDir,
          "node_modules",
          "onnxruntime-web",
          "dist",
          "ort-wasm-simd-threaded.jsep.wasm",
        );
        const compressed = zlib.gzipSync(fs.readFileSync(jsepSource), { level: 9 });
        fs.writeFileSync(path.join(ogDestDir, ORT_JSEP_WASM_BIN), compressed);
      }
    },
  };
}

export default defineConfig(({ mode, command }) => {
  loadEnv(mode, ".", "");
  const cliBase = readCliBaseArg(process.argv);
  const baseOverride = process.env.SITE_BASE ? normalizeBase(process.env.SITE_BASE) : undefined;
  const effectiveBase = cliBase ? normalizeBase(cliBase) : (baseOverride ?? "/");
  const isPagesBuild = effectiveBase === PAGES_BASE || process.env.GITHUB_PAGES === "true";
  const compressOrtJsepWasm =
    command === "build" && !isPagesBuild && process.env.SITE_COMPRESS_ORT_WASM !== "false";

  return {
    ...(baseOverride ? { base: baseOverride } : {}),
    define: {
      __SPRITE_BOY_ORT_JSEP_BIN__: JSON.stringify(compressOrtJsepWasm ? ORT_JSEP_WASM_BIN : ""),
    },
    server: {
      port: 20068,
      strictPort: true,
      host: "127.0.0.1",
    },
    preview: {
      port: 20069,
      strictPort: true,
    },
    plugins: [
      react(),
      tailwindcss(),
      stripOrtJsepWasmAssetPlugin(compressOrtJsepWasm),
      siteDistributionPlugin(compressOrtJsepWasm),
    ],
    worker: {
      plugins: () => [stripOrtJsepWasmAssetPlugin(compressOrtJsepWasm)],
    },
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "."),
      },
    },
    build: {
      target: "es2022",
      sourcemap: false,
    },
  };
});
