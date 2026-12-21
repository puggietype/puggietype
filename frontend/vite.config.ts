import {
  defineConfig,
  loadEnv,
  UserConfig,
  BuildEnvironmentOptions,
  PluginOption,
  CSSOptions,
} from "vite";
import path from "node:path";
import injectHTML from "vite-plugin-html-inject";
import childProcess from "child_process";
import autoprefixer from "autoprefixer";
import { Fonts } from "./src/ts/constants/fonts";
import { fontawesomeSubset } from "./vite-plugins/fontawesome-subset";
import { fontPreview } from "./vite-plugins/font-preview";
import { envConfig } from "./vite-plugins/env-config";
import { resolvePlatform, type BuildPlatform } from "./vite-plugins/platform";
import { languageHashes } from "./vite-plugins/language-hashes";
import { minifyJson } from "./vite-plugins/minify-json";
import { pagesHeaders } from "./vite-plugins/pages-headers";
import { ga4CspSources, mergeCspSources } from "./vite-plugins/ga4-csp";
import { firebaseStub } from "./vite-plugins/firebase-stub";
import {
  accountsCspSources,
  accountsKidsBlockedSources,
  accountsRedirects,
  accountsTailwindSources,
  checkAccountsEnv,
  isAccountsEnabled,
} from "./vite-plugins/accounts-env";
import { versionFile } from "./vite-plugins/version-file";
import { oxlintChecker } from "./vite-plugins/oxlint-checker";
import { injectPreload } from "./vite-plugins/inject-preload";
import { inlineStaticPageCss } from "./vite-plugins/inline-static-css";
import { steamAssetClearance } from "./vite-plugins/steam-asset-clearance";
import { notFoundPage } from "./vite-plugins/not-found-page";
import { routePages } from "./vite-plugins/route-pages";
import { legalMarkdown } from "./vite-plugins/legal-markdown";
import { KEEP_COMMENTS } from "./vite-plugins/email-off";
import { staticConsentScript } from "./vite-plugins/static-consent-script";
import {
  isGithubSponsorsEnabled,
  isKofiEnabled,
  supportLinks,
} from "./vite-plugins/support-links";
import {
  getCommitHash,
  getSourceLinks,
  parseSourceUrlMode,
  shouldSkipTarball,
  sourceTarball,
} from "./vite-plugins/source-links";
import Inspect from "vite-plugin-inspect";
import { ViteMinifyPlugin } from "vite-plugin-minify";
import { VitePWA } from "vite-plugin-pwa";
import { KnownFontName } from "@monkeytype/schemas/fonts";
import solidPlugin from "vite-plugin-solid";
import devtools from "solid-devtools/vite";
import tailwindcss from "@tailwindcss/vite";

function getFontsConfig(): string {
  return `\n${Object.keys(Fonts)
    .sort()
    .map((name: string) => {
      const config = Fonts[name as KnownFontName];
      if (config.systemFont === true) return "";
      return `"${name.replaceAll("_", " ")}": (
        "src": "${config.fileName}",
        "weight": ${config.weight ?? 400},
        ),`;
    })
    .join("\n")}\n`;
}

function pad(
  numbers: number[],
  maxLength: number,
  fillString: string,
): string[] {
  return numbers.map((number) =>
    number.toString().padStart(maxLength, fillString),
  );
}

function getClientVersion(isDevelopment: boolean): string {
  if (isDevelopment) {
    return "DEVELOPMENT_CLIENT";
  }
  const date = new Date();
  const versionPrefix = pad(
    [date.getFullYear(), date.getMonth() + 1, date.getDate()],
    2,
    "0",
  ).join(".");
  const versionSuffix = pad([date.getHours(), date.getMinutes()], 2, "0").join(
    ".",
  );
  const version = [versionPrefix, versionSuffix].join("_");

  try {
    const commitHash = childProcess
      .execSync("git rev-parse --short HEAD")
      .toString();

    return `${version}_${commitHash}`.replace(/\n/g, "");
  } catch (e) {
    return `${version}_unknown-hash`;
  }
}

/** Enable for font awesome v6 */
/*
function sassList(values) {
  return values.map((it) => `"${it}"`).join(",");
}
*/

function getPlugins({
  isDevelopment,
  env,
  platform,
}: {
  isDevelopment: boolean;
  env: Record<string, string>;
  platform: BuildPlatform;
}): PluginOption[] {
  const clientVersion = getClientVersion(isDevelopment);
  const sourceLinks = getSourceLinks({
    commitHash: getCommitHash(),
    mode: parseSourceUrlMode(env["SOURCE_URL_MODE"]),
    skipTarball: shouldSkipTarball(process.env),
  });

  const plugins: PluginOption[] = [
    envConfig({ isDevelopment, clientVersion, env, sourceLinks }),
    sourceTarball(sourceLinks),
    languageHashes({ skip: isDevelopment }),
    injectHTML() as PluginOption,
    staticConsentScript(),
    // Ko-fi / GitHub Sponsors footer link and About section (static pages)
    supportLinks({
      kofi: isKofiEnabled(env),
      githubSponsors: isGithubSponsorsEnabled(env),
      platform,
    }),
    legalMarkdown({ dir: path.resolve(__dirname, "src/legal") }),
    // PLATFORM from the build script shell only, never .env (see 432d097)
    steamAssetClearance({ platform: resolvePlatform(process.env) }),
    accountsTailwindSources({
      enabled: isAccountsEnabled(env),
      cssFile: path.resolve(__dirname, "src/styles/tailwind.css"),
    }),
    tailwindcss(),

    solidPlugin(),
    devtools({
      autoname: true,
    }),
  ];

  // The type-aware oxlint checker spawns tsgolint processes of ~2 GB each;
  // several dev servers at once exhausted the box's memory. Opt in with
  // OXLINT_CHECKER=1 (lint-staged still lints on commit).
  const devPlugins: PluginOption[] = [
    ...(process.env["OXLINT_CHECKER"] === "1"
      ? [
          oxlintChecker({
            debounceDelay: 125,
            typeAware: true,
            overlay: isDevelopment,
          }),
        ]
      : []),
    Inspect(),
  ];

  const extraCsp = mergeCspSources([
    isAccountsEnabled(env) ? accountsCspSources(env) : undefined,
    ga4CspSources(env["GA4_MEASUREMENT_ID"]),
  ]);
  const prodPlugins: PluginOption[] = [
    fontPreview(),
    fontawesomeSubset(),
    versionFile({ clientVersion }),
    // keeps cloudflare's email_off comments (see vite-plugins/email-off.ts)
    ViteMinifyPlugin({ ignoreCustomComments: KEEP_COMMENTS }),
    VitePWA({
      // injectRegister: "networkfirst",
      injectRegister: null,
      registerType: "autoUpdate",
      manifest: {
        short_name: "puggietype",
        name: "puggietype",
        description: "a minimalist typing test with a little pug",
        start_url: "/",
        icons: [
          {
            src: "/images/favicon/maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/images/favicon/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/images/favicon/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
        ],
        background_color: "#161514",
        display: "standalone",
        theme_color: "#161514",
      },
      manifestFilename: "manifest.json",
      workbox: {
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globIgnores: ["**/.*"],
        globPatterns: [],
        navigateFallback: "",
        runtimeCaching: [
          {
            urlPattern: (options) => {
              return (
                options.sameOrigin && !options.url.pathname.startsWith("/ws")
              );
            },
            handler: "NetworkFirst",
            options: {},
          },
          {
            urlPattern: (options) => {
              //disable caching for version.json
              return options.url.pathname === "/version.json";
            },
            handler: "NetworkOnly",
            options: {},
          },
        ],
      },
    }),
    injectPreload(),
    inlineStaticPageCss(),
    notFoundPage(),
    routePages(),
    accountsRedirects({ enabled: isAccountsEnabled(env) }),
    minifyJson(),
    pagesHeaders({
      wsUrl: env["VITE_WS_URL"],
      ...(extraCsp === undefined ? {} : { extraCsp }),
      kidsBlocked: isAccountsEnabled(env)
        ? accountsKidsBlockedSources(env)
        : [],
    }),
  ];

  return [...plugins, ...(isDevelopment ? devPlugins : prodPlugins)].filter(
    (it) => it !== null,
  );
}

function getBuildOptions({
  enableSourceMaps,
  standalone,
}: {
  enableSourceMaps: boolean;
  standalone: boolean;
}): BuildEnvironmentOptions {
  return {
    sourcemap: enableSourceMaps,
    emptyOutDir: true,
    outDir: "../dist",
    assetsInlineLimit: 0, //dont inline small files as data
    rolldownOptions: {
      input: {
        puggietype: path.resolve(__dirname, "src/index.html"),
        // firebase email actions (verify, reset password): needs auth
        ...(standalone
          ? {}
          : { email: path.resolve(__dirname, "src/email-handler.html") }),
        privacy: path.resolve(__dirname, "src/privacy.html"),
        terms: path.resolve(__dirname, "src/terms.html"),
        // static content pages, served by pages at their clean url (/faq, /guide/about)
        faq: path.resolve(__dirname, "src/faq.html"),
        contact: path.resolve(__dirname, "src/contact.html"),
        creators: path.resolve(__dirname, "src/creators.html"),
        // directory index: dist/guide/index.html is served at /guide/
        "guide/index": path.resolve(__dirname, "src/guide/index.html"),
        "guide/about": path.resolve(__dirname, "src/guide/about.html"),
        "guide/editorial-policy": path.resolve(
          __dirname,
          "src/guide/editorial-policy.html",
        ),
        "guide/wpm-accuracy": path.resolve(
          __dirname,
          "src/guide/wpm-accuracy.html",
        ),
        "guide/average-typing-speed": path.resolve(
          __dirname,
          "src/guide/average-typing-speed.html",
        ),
        "guide/typing-tips": path.resolve(
          __dirname,
          "src/guide/typing-tips.html",
        ),
        "guide/multiplayer": path.resolve(
          __dirname,
          "src/guide/multiplayer.html",
        ),
        "guide/modes-settings": path.resolve(
          __dirname,
          "src/guide/modes-settings.html",
        ),
        "guide/touch-typing-beginners": path.resolve(
          __dirname,
          "src/guide/touch-typing-beginners.html",
        ),
        "guide/home-row-finger-placement": path.resolve(
          __dirname,
          "src/guide/home-row-finger-placement.html",
        ),
        "guide/type-faster": path.resolve(
          __dirname,
          "src/guide/type-faster.html",
        ),
        "guide/keyboard-layouts": path.resolve(
          __dirname,
          "src/guide/keyboard-layouts.html",
        ),
        "guide/typing-ergonomics": path.resolve(
          __dirname,
          "src/guide/typing-ergonomics.html",
        ),
        "guide/typing-test-math": path.resolve(
          __dirname,
          "src/guide/typing-test-math.html",
        ),
        "guide/improve-accuracy": path.resolve(
          __dirname,
          "src/guide/improve-accuracy.html",
        ),
        "guide/1-minute-typing-test": path.resolve(
          __dirname,
          "src/guide/1-minute-typing-test.html",
        ),
        "guide/typing-test-for-jobs": path.resolve(
          __dirname,
          "src/guide/typing-test-for-jobs.html",
        ),
        "guide/punctuation-numbers": path.resolve(
          __dirname,
          "src/guide/punctuation-numbers.html",
        ),
        "guide/typing-code": path.resolve(
          __dirname,
          "src/guide/typing-code.html",
        ),
        "guide/quote-typing-practice": path.resolve(
          __dirname,
          "src/guide/quote-typing-practice.html",
        ),
        "guide/custom-text-typing-practice": path.resolve(
          __dirname,
          "src/guide/custom-text-typing-practice.html",
        ),
        "guide/typing-for-kids": path.resolve(
          __dirname,
          "src/guide/typing-for-kids.html",
        ),
        "guide/teaching-kids-to-type": path.resolve(
          __dirname,
          "src/guide/teaching-kids-to-type.html",
        ),
        // no 404.html: its absence turns on cloudflare pages' spa fallback
      },
      output: {
        assetFileNames: (assetInfo) => {
          let extType = (assetInfo.names[0] as string).split(".").at(1);

          if (extType === undefined) {
            throw new Error(
              `Could not determine asset type for asset: ${assetInfo.names[0]}`,
            );
          }

          if (/png|jpe?g|svg|gif|tiff|bmp|ico/i.test(extType)) {
            extType = "images";
          }
          if (
            /\.(woff|woff2|eot|ttf|otf)$/.test(assetInfo.names[0] as string)
          ) {
            return `webfonts/[name]-[hash].${extType}`;
          }
          // oxlint-disable-next-line no-deprecated
          if (assetInfo.name === "misc.css") {
            return `${extType}/vendor.[hash][extname]`;
          }

          return `${extType}/[name].[hash][extname]`;
        },
        chunkFileNames: "js/[name].[hash].js",
        entryFileNames: "js/[name].[hash].js",
        codeSplitting: {
          groups: [
            // keeps the boot entry (ts/boot.ts) free of static imports: it
            // only needs the dynamic import helper
            {
              name: "preload-helper",
              test: /preload-helper/,
            },
            // incl. the firebase/* wrappers: their registerVersion side effect
            // would otherwise sit in (boot-loaded) vendor and pull this in
            {
              name: "vendor-firebase",
              test: /node_modules\/@?firebase\//,
            },
            {
              name: "puggietype-packages",
              test: /monkeytype\/packages\//,
            },
            // date-fns is used on boot; claimed before vendor-chart so the
            // chart.js date adapter doesn't drag it (and chart.js) into boot
            {
              name: "vendor-date",
              test: /node_modules\/date-fns\//,
            },
            {
              name: "vendor-chart",
              test: /node_modules\/chart/,
            },
            // boot.ts imports chunk-reload statically; keep it out of
            // puggietype-utils so the boot entry does not modulepreload
            // puggietype-utils + vendor-date (~273 kB) before the first paint
            {
              name: "chunk-reload",
              test: /src\/ts\/utils\/chunk-reload\.ts$/,
            },
            {
              name: "puggietype-utils",
              test: /src\/ts\/utils\//,
            },
            {
              name: "vendor",
              test: /node_modules\//,
            },
          ],
        },
      },
    },
  };
}

function getCssOptions({
  isDevelopment,
}: {
  isDevelopment: boolean;
}): CSSOptions {
  return {
    devSourcemap: true,
    postcss: {
      plugins: [autoprefixer({})],
    },
    preprocessorOptions: {
      scss: {
        additionalData(source: string, fp: string) {
          if (isDevelopment || fp.endsWith("index.scss")) {
            /** Enable for font awesome v6 */
            /*
                const fontawesomeClasses = getFontawesomeConfig();

                //inject variables into sass context
                $fontawesomeBrands: ${sassList(
                  fontawesomeClasses.brands
                )};             
                $fontawesomeSolid: ${sassList(fontawesomeClasses.solid)};
              */

            const bypassFonts = isDevelopment
              ? `
                $fontAwesomeOverride:"@fortawesome/fontawesome-free/webfonts";
                $previewFontsPath:"webfonts";`
              : "";
            const fonts = `
              ${bypassFonts}
              $fonts: (${getFontsConfig()});
              `;
            return `
              //inject variables into sass context
              ${fonts}
            
              ${source}`;
          } else {
            return source;
          }
        },
      },
    },
  };
}

const STEAM_DEFAULT_WS_URL = "wss://ws.puggietype.com/ws";

export default defineConfig(({ mode }): UserConfig => {
  const env = loadEnv(mode, process.cwd(), "");
  const isDevelopment = mode !== "production";

  if (!isDevelopment) {
    if (
      env["BACKEND_URL"] !== undefined &&
      env["RECAPTCHA_SITE_KEY"] === undefined
    ) {
      throw new Error(`${mode}: RECAPTCHA_SITE_KEY is not defined`);
    }
    if (isAccountsEnabled(env)) checkAccountsEnv(env);
  }

  // no BACKEND_URL => no auth/api: swap the Firebase SDK for a stub and let
  // the minifier drop backend-only code (reCAPTCHA loader) behind __STANDALONE__
  const standalone = (env["BACKEND_URL"] ?? "") === "";
  // PLATFORM=steam selects the desktop flavor; unset means web. Read from the
  // build script's shell only (process.env), never from loadEnv/.env files.
  const platform = resolvePlatform(process.env);
  // the steam build loads from local files: no same-origin /ws, so it always
  // bakes in an absolute server URL (the runtime falls back the same way)
  if (platform === "steam" && (env["VITE_WS_URL"] ?? "") === "") {
    process.env["VITE_WS_URL"] = STEAM_DEFAULT_WS_URL;
  }
  const firebaseStubPath = path.resolve(
    __dirname,
    "src/ts/standalone/firebase-stub.ts",
  );

  // accounts sign-in (VITE_FEATURE_ACCOUNTS) keeps the real SDK for its own
  // lazy module; everything else still gets the stub
  const firebaseSdkModule = isAccountsEnabled(env)
    ? path.resolve(__dirname, "src/ts/accounts/firebase-sdk.ts")
    : undefined;

  return {
    plugins: [
      ...(standalone
        ? [
            firebaseStub({
              stub: firebaseStubPath,
              allowImporter: firebaseSdkModule,
            }),
          ]
        : []),
      ...getPlugins({ isDevelopment, env, platform }),
    ],
    define: {
      __STANDALONE__: JSON.stringify(standalone),
      __PLATFORM__: JSON.stringify(platform),
      __FEATURE_ACCOUNTS__: JSON.stringify(isAccountsEnabled(env)),
      __FEATURE_KOFI__: JSON.stringify(isKofiEnabled(env)),
      __FEATURE_GITHUB_SPONSORS__: JSON.stringify(isGithubSponsorsEnabled(env)),
    },
    resolve: {
      alias: standalone
        ? [
            {
              find: /^.*\/load-firebase-config$/,
              replacement: firebaseStubPath,
            },
          ]
        : [],
    },
    build: getBuildOptions({ enableSourceMaps: false, standalone }),
    css: getCssOptions({ isDevelopment }),
    server: {
      open: env["SERVER_OPEN"] !== "false",
      port: 3000,
      strictPort: true,
      host: "0.0.0.0",
      // cloudflare quick tunnels use random *.trycloudflare.com hosts
      allowedHosts: true,
      // hmr: no port set, so the client reuses the page's host/port/protocol
      // (works through https tunnels on 443)
      proxy: {
        // PUGGIE_WS_PROXY_TARGET (or legacy MP_WS_TARGET) points a second dev
        // server or `vite preview` (inherits this proxy) at a test WS server
        "/ws": {
          target:
            process.env["PUGGIE_WS_PROXY_TARGET"] ??
            process.env["MP_WS_TARGET"] ??
            "ws://localhost:2567",
          ws: true,
        },
        // same game server, over http: GET/POST /leaderboards
        "/leaderboards": {
          target: (
            process.env["PUGGIE_WS_PROXY_TARGET"] ??
            process.env["MP_WS_TARGET"] ??
            "ws://localhost:2567"
          ).replace(/^ws/, "http"),
        },
      },
      watch: {
        //we rebuild the whole contracts package when a file changes
        //so we only want to watch one file
        ignored: [/.*\/packages\/contracts\/dist\/(?!configs).*/],
      },
    },
    clearScreen: false,
    root: "src",
    publicDir: "../static",
    optimizeDeps: {
      exclude: ["@fortawesome/fontawesome-free"],
    },
  };
});
