import { Parser } from "htmlparser2";

export interface ExtractedScriptTag {
  index: number;
  src: string;
  type: string;
  consentAttr: string;
  className: string;
  text: string;
}

export interface ExtractedAnchorTag {
  href: string;
  text: string;
}

export interface ExtractedMetaTag {
  name: string;
  property: string;
  content: string;
}

export interface ExtractedHtmlSignals {
  title: string;
  metas: ExtractedMetaTag[];
  scripts: ExtractedScriptTag[];
  anchors: ExtractedAnchorTag[];
  visibleBodyText: string;
}

const SKIPPED_BODY_TAGS = new Set(["input", "textarea", "select", "script", "style", "code", "pre"]);
const MAX_EXTRACT_HTML_CHARS = 1_500_000;

/**
 * Single-pass streaming O(N) HTML parser built on htmlparser2.
 * Avoids quadratic DOM tree selectors and recursive stack overflows on deeply nested markup.
 */
export function extractHtmlSignals(rawHtml: string): ExtractedHtmlSignals {
  const html = rawHtml.length > MAX_EXTRACT_HTML_CHARS ? rawHtml.slice(0, MAX_EXTRACT_HTML_CHARS) : rawHtml;

  let title = "";
  let inTitle = false;
  let inBody = false;
  let skipDepth = 0;

  let currentScript: {
    index: number;
    src: string;
    type: string;
    consentAttr: string;
    className: string;
    chunks: string[];
  } | null = null;

  let currentAnchor: {
    href: string;
    chunks: string[];
  } | null = null;

  const metas: ExtractedMetaTag[] = [];
  const scripts: ExtractedScriptTag[] = [];
  const anchors: ExtractedAnchorTag[] = [];
  const bodyChunks: string[] = [];

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        const tag = name.toLowerCase();

        if (tag === "title" && !title) {
          inTitle = true;
        }
        if (tag === "body") {
          inBody = true;
        }
        if (inBody && SKIPPED_BODY_TAGS.has(tag)) {
          skipDepth++;
        }

        if (tag === "meta") {
          metas.push({
            name: (attribs.name ?? "").trim().toLowerCase(),
            property: (attribs.property ?? "").trim().toLowerCase(),
            content: (attribs.content ?? "").trim(),
          });
        } else if (tag === "script") {
          const consentAttr =
            attribs["data-cookieconsent"] ??
            attribs["data-cookieyes"] ??
            attribs["data-service"] ??
            attribs["data-category"] ??
            attribs["data-cli-class"] ??
            "";
          currentScript = {
            index: scripts.length,
            src: (attribs.src ?? "").trim(),
            type: (attribs.type ?? "").trim().toLowerCase(),
            consentAttr: consentAttr.trim().toLowerCase(),
            className: (attribs.class ?? "").trim().toLowerCase(),
            chunks: [],
          };
        } else if (tag === "a" && typeof attribs.href === "string") {
          currentAnchor = {
            href: attribs.href.trim(),
            chunks: [],
          };
        }
      },

      ontext(text) {
        if (inTitle && !title) {
          title += text;
        }
        if (currentScript) {
          currentScript.chunks.push(text);
        }
        if (currentAnchor) {
          currentAnchor.chunks.push(text);
        }
        if (inBody && skipDepth === 0) {
          bodyChunks.push(text);
        }
      },

      onclosetag(name) {
        const tag = name.toLowerCase();

        if (tag === "title" && inTitle) {
          inTitle = false;
          title = title.trim();
        }
        if (tag === "script" && currentScript) {
          scripts.push({
            index: currentScript.index,
            src: currentScript.src,
            type: currentScript.type,
            consentAttr: currentScript.consentAttr,
            className: currentScript.className,
            text: currentScript.chunks.join(""),
          });
          currentScript = null;
        }
        if (tag === "a" && currentAnchor) {
          anchors.push({
            href: currentAnchor.href,
            text: currentAnchor.chunks.join("").replace(/\s+/g, " ").trim(),
          });
          currentAnchor = null;
        }
        if (inBody && SKIPPED_BODY_TAGS.has(tag) && skipDepth > 0) {
          skipDepth--;
        }
        if (tag === "body") {
          inBody = false;
          skipDepth = 0;
        }
      },
    },
    { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true },
  );

  parser.write(html);
  parser.end();

  return {
    title: title.trim(),
    metas,
    scripts,
    anchors,
    visibleBodyText: bodyChunks.join(" ").replace(/\s+/g, " ").trim(),
  };
}
