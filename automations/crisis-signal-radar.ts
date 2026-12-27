import fs from "node:fs/promises";
import path from "node:path";

interface SignalHit {
  source: "reddit" | "hackernews";
  community: string;
  title: string;
  url: string;
  matchedKeyword: string;
  draftReply: string;
}

const CORE_SUBJECT_TERMS = [
  "cookiebot",
  "consent mode",
  "ad_user_data",
  "ad_personalization",
  "onetrust",
  "cookieyes",
  "cookie banner",
  "gdpr",
  "google tag manager",
  "gtag",
  "ga4",
  "pre-consent",
];

const PROBLEM_INTENT_TERMS = [
  "drop",
  "broken",
  "fail",
  "issue",
  "bug",
  "price",
  "pricing",
  "expensive",
  "upgrade",
  "alternative",
  "migrate",
  "audit",
  "check",
  "scanner",
  "monitor",
  "compliance",
  "consent",
  "ads",
  "conversion",
  "gtm",
  "banner",
  "pixel",
  "script",
  "wordpress",
  "shopify",
  "ask hn",
  "show hn",
];

const NOISE_EXCLUSION_TERMS = [
  "windows 11",
  "photoshop",
  "monero",
  "secretslib",
  "malware",
  "who wants to be hired",
  "mcdonald",
  "ebay",
  "cnet",
  "older ai models",
  "limitless: personalized ai",
];

const SUBREDDITS = ["PPC", "Wordpress", "analytics", "googleads", "gdpr"];
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://consentpulse.app").replace(/\/$/, "");

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function isRelevantCrisisSignal(title: string, body = ""): string | null {
  const cleanTitle = title.trim().toLowerCase();
  const combined = `${cleanTitle} ${body.trim().toLowerCase()}`;
  if (!cleanTitle || cleanTitle === "[dead]" || cleanTitle === "[flagged]") return null;
  if (NOISE_EXCLUSION_TERMS.some((noise) => cleanTitle.includes(noise))) return null;

  // Require the core compliance/CMP/tag keyword to appear directly in the story title (or Ask/Show text body)
  const matched = CORE_SUBJECT_TERMS.find((kw) => cleanTitle.includes(kw));
  if (!matched) return null;

  // Require explicit buying/troubleshooting/compliance problem-intent context
  const hasIntent = PROBLEM_INTENT_TERMS.some((intent) => combined.includes(intent));
  return hasIntent ? matched : null;
}

function buildThreadSpecificDraftReply(title: string, community: string, matched: string): string {
  const lower = title.toLowerCase();
  if (/show hn/i.test(lower)) {
    return `[For "${title}" on ${community}]: Great angle tackling privacy/consent overhead. One edge case worth surfacing for PPC teams is raw DOM script ordering—even compliant banners break Google Ads EEA modeling if gtm.js fires above gtag('consent','default') or omits ad_user_data / ad_personalization. Built a lightweight HTML order checker at ${APP_URL}/tools/consent-mode-v2-checker if you want to compare outputs.`;
  }
  if (/cookiebot|onetrust|cookieyes|pricing|alternative/i.test(lower) || /cookiebot|onetrust|cookieyes/.test(matched)) {
    return `[Re: "${title}"]: On ${community}, the two biggest traps after leaving ${matched} are (1) faceted/blog tag URLs triggering subpage auto-upgrades and (2) theme/plugin updates knocking gtag('consent','default') below gtm.js. You can verify raw <head> order & pre-consent pixel leaks on any domain at ${APP_URL}/compare/cookiebot-alternative without per-subpage surprises.`;
  }
  if (/consent mode|ad_user_data|ad_personalization|gtm|gtag|ga4|ads|conversion/.test(lower + " " + matched)) {
    return `[Re: "${title}"]: Whenever Tag Assistant looks fine manually yet Google Ads conversions or GA4 attribution drop, inspect the raw pre-click HTML before anyone hits Accept: confirm gtag('consent','default') includes all 4 keys (ad_storage, analytics_storage, ad_user_data, ad_personalization + wait_for_update: 500) BEFORE gtm.js executes. Free 10s DOM order check: ${APP_URL}/tools/consent-mode-v2-checker.`;
  }
  return `[Re: "${title}"]: Good practical way to verify "${matched}" claims on live client domains is scanning raw initial HTML for un-gated Meta/TikTok/HubSpot pixels alongside /.well-known/gpc.json before JS interaction happens. Free live scanner here: ${APP_URL}/tools/pre-consent-tracker-scanner.`;
}

async function fetchRedditSignals(): Promise<SignalHit[]> {
  const hits: SignalHit[] = [];
  for (const sub of SUBREDDITS) {
    try {
      const res = await fetch(`https://www.reddit.com/r/${sub}/new.rss`, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; ConsentPulseSignalCheck/1.0)" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
      for (const entry of entries) {
        const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
        const linkMatch = entry.match(/<link[^>]*href="([^"]+)"/);
        const contentMatch = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/);
        const title = stripHtml(titleMatch?.[1] ?? "");
        const url = linkMatch?.[1] ?? "";
        const body = stripHtml(contentMatch?.[1] ?? "");
        if (!title || !url) continue;
        const matched = isRelevantCrisisSignal(title, body);
        if (matched) {
          hits.push({
            source: "reddit",
            community: `r/${sub}`,
            title,
            url,
            matchedKeyword: matched,
            draftReply: buildThreadSpecificDraftReply(title, `r/${sub}`, matched),
          });
        }
      }
    } catch {
      // skip unreachable subreddit cleanly
    }
  }
  return hits;
}

async function fetchHnSignals(): Promise<SignalHit[]> {
  const hits: SignalHit[] = [];
  const seenIds = new Set<string>();
  const queries = [
    '"Cookiebot"',
    '"Consent Mode"',
    '"OneTrust"',
    '"CookieYes"',
    '"ad_user_data"',
    '"cookie banner" GDPR',
    '"Google Tag Manager" consent',
  ];

  for (const q of queries) {
    try {
      // Restrict strictly to HN stories (tags=story) so stray comment mentions never pollute results
      const res = await fetch(
        `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=20`,
        { signal: AbortSignal.timeout(5000) },
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        hits?: Array<{
          objectID?: string;
          title?: string;
          story_text?: string;
        }>;
      };
      for (const h of json.hits ?? []) {
        const title = stripHtml(h.title || "");
        const body = stripHtml(h.story_text || "");
        const matched = isRelevantCrisisSignal(title, body);
        const idKey = String(h.objectID || "");
        if (!matched || !h.objectID || seenIds.has(idKey)) continue;
        seenIds.add(idKey);
        hits.push({
          source: "hackernews",
          community: "Hacker News",
          title,
          url: `https://news.ycombinator.com/item?id=${h.objectID}`,
          matchedKeyword: matched,
          draftReply: buildThreadSpecificDraftReply(title, "Hacker News", matched),
        });
      }
    } catch {
      // skip network timeout cleanly
    }
  }
  return hits;
}

async function main() {
  const [redditHits, hnHits] = await Promise.all([fetchRedditSignals(), fetchHnSignals()]);
  const all = [...redditHits, ...hnHits];

  const lines = [
    `# Crisis-Signal Community Intercept Digest (${new Date().toISOString().slice(0, 10)})`,
    "",
    `> Human-in-the-loop rule: Never auto-post spam. HN Algolia queries are strictly filtered to \`tags=story\` with title + problem-intent verification so off-topic noise never matches.`,
    "",
    `Total strictly filtered crisis signals captured: **${all.length}**`,
    "",
  ];

  for (const item of all.slice(0, 25)) {
    lines.push(`## [${item.community}] ${item.title}`);
    lines.push(`- **Thread:** ${item.url}`);
    lines.push(`- **Matched Trigger:** \`${item.matchedKeyword}\``);
    lines.push(`- **Thread-Specific Draft Reply:** ${item.draftReply}`);
    lines.push("");
  }

  const outDir = path.resolve(process.cwd(), "marketing");
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "crisis_signal_digest.md");
  await fs.writeFile(outPath, lines.join("\n"), "utf8");
  console.log(`Saved ${all.length} strictly filtered crisis signals to marketing/crisis_signal_digest.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
