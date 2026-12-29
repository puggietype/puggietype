import { IndexHtmlTransformContext, Plugin } from "vite";
// eslint-disable-next-line import/no-unresolved
import UnpluginInjectPreload from "unplugin-inject-preload/vite";
import path from "node:path";

/** CSS files preloaded by the main SPA index.html (excludes static-page stylesheets). */
export const PRELOAD_CSS_MATCH =
  /css\/(?!standalone\.|static-page\.|static-boot\.).*\.css$/;

/** True only for the root SPA index.html, not nested index pages like guide/index.html. */
export function isRootIndexHtml(
  filename: string,
  root = path.resolve("./src"),
): boolean {
  return path.resolve(filename) === path.resolve(root, "index.html");
}

export function injectPreload(root = path.resolve("./src")): Plugin {
  const base = UnpluginInjectPreload({
    // no font preloads: on slow mobile links five fonts (~260 KB, mostly icon
    // fonts) competed with the boot JS; the css discovers the ones a page uses
    files: [
      {
        // standalone, static-page and static-boot css belong to static pages
        // (and are inlined there), never to index.html
        outputMatch: PRELOAD_CSS_MATCH,
        attributes: {
          as: "style",
          type: "text/css",
          rel: "preload",
          crossorigin: true,
        },
      },
    ],
    injectTo: "head-prepend",
  }) as {
    name: string;
    vite: {
      transformIndexHtml: {
        handler: (html: string, ctx: IndexHtmlTransformContext) => string;
      };
    };
  };

  return {
    name: base.name,
    ...base.vite,
    transformIndexHtml(html, ctx) {
      // only add preload to the root SPA index.html, not /guide/index.html
      if (!isRootIndexHtml(ctx.filename, root)) {
        return html;
      }
      return base.vite.transformIndexHtml.handler(html, ctx);
    },
  };
}
