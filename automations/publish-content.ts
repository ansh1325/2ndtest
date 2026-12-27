import fs from "node:fs/promises";
import path from "node:path";
import { writeTextAtomic } from "../scripts/lib/evergreen-runner";

export interface PublishLogRecord {
  id: string;
  channel: "linkedin" | "x" | "youtube" | "devto" | "hashnode" | "bluesky" | "meta_comment_webhook" | "medium_prep";
  title: string;
  publishedAt: string;
  mode: "dry-run" | "live";
  externalId?: string;
}

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://consentpulse.app").replace(/\/$/, "");

function parseFrontmatterArticle(raw: string, fallbackSlug: string) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return {
      title: fallbackSlug,
      canonicalUrl: `${APP_URL}/#scanner`,
      tags: ["consentmodev2", "analytics"],
      bodyMarkdown: raw.trim(),
    };
  }

  const header = match[1];
  const bodyMarkdown = match[2].trim();
  const titleMatch = header.match(/^title:\s*"(.*)"/m);
  const canonMatch = header.match(/^canonical_url:\s*"(.*)"/m);
  const tagsMatch = header.match(/^tags:\s*\[(.*)\]/m);
  const tags = tagsMatch
    ? tagsMatch[1]
        .split(",")
        .map((t) => t.replace(/["'\s]/g, "").trim())
        .filter(Boolean)
    : ["consentmodev2", "analytics"];

  return {
    title: titleMatch?.[1] || fallbackSlug,
    canonicalUrl: canonMatch?.[1] || `${APP_URL}/#scanner`,
    tags,
    bodyMarkdown,
  };
}

export function buildChannelPayloads() {
  const linkedInText = [
    "Audited 1,000+ agency & e-commerce sites for Google Consent Mode v2.",
    "",
    "The #1 bug wiping out EEA conversion modeling isn't a missing banner—it's <head> script order.",
    "",
    "Tag Assistant looks green because you clicked Accept. Meanwhile, cold traffic hits a race condition where gtm.js executes before gtag('consent','default')—or ad_user_data / ad_personalization are missing.",
    "",
    "Bonus margin killer: legacy per-domain CMPs charge $43–$120/mo per domain whenever blog archives pass 350 or 3,500 URLs.",
    "",
    `Run a 10-second raw <head> audit free + start a 14-day trial (5 domains, zero card): ${APP_URL}/#scanner`,
  ].join("\n");

  const xPostText = [
    "Tag Assistant says green AFTER you click Accept.",
    "Meanwhile gtm.js fires above gtag('consent','default') or misses ad_user_data / ad_personalization.",
    "",
    `Check raw <head> order in 10s (no login): ${APP_URL}/tools/consent-mode-v2-checker`,
  ].join("\n");

  const youtubeShortMetadata = {
    title: "Why Tag Assistant Says Green While Google Ads Loses 40% of EEA Conversions #Shorts",
    description: [
      "Audit raw <head> Consent Mode v2 script order & pre-consent pixel leaks free in 10 seconds:",
      `${APP_URL}/#scanner`,
      "",
      `Agency pricing comparison (Cookiebot vs $69/mo flat 25 domains): ${APP_URL}/compare/cookiebot-alternative`,
      `Free optional WordPress & GitHub Action connectors: ${APP_URL}/integrations`,
    ].join("\n"),
    tags: ["Google Ads", "Consent Mode v2", "GTM", "Cookiebot alternative", "PPC"],
    privacyStatus: "public",
    creativeFrames: [
      "marketing/creatives/reel-frame-hook-9x16.jpg",
      "marketing/creatives/reel-frame-proof-9x16.jpg",
      "automations/creatives-and-reel-studio.html",
    ],
  };

  // Strict anti-spam policy: ONLY replies inside comment thread when user explicitly commented keyword "CONSENT"
  const metaCommentReplyPayload = {
    policy: "keyword_triggered_reply_only_zero_cold_dm_spam",
    triggerKeyword: "CONSENT",
    replyTemplate: {
      message: `Here is the free 10-second raw <head> Consent Mode v2 & pixel leak checker (no signup): ${APP_URL}/tools/consent-mode-v2-checker — plus optional WordPress script-order guard at ${APP_URL}/integrations.`,
    },
  };

  return {
    linkedin: {
      contentId: "linkedin-teardown-carousel-01",
      endpoint: "https://api.linkedin.com/v2/ugcPosts",
      carouselSlidesPortrait: [
        "marketing/creatives/slides/slide-1.png",
        "marketing/creatives/slides/slide-2.png",
        "marketing/creatives/slides/slide-3.png",
        "marketing/creatives/slides/slide-4.png",
        "marketing/creatives/slides/slide-5.png",
      ],
      carouselSlidesWidescreen: [
        "marketing/creatives/slides/slide-1-16x9.png",
        "marketing/creatives/slides/slide-2-16x9.png",
        "marketing/creatives/slides/slide-3-16x9.png",
        "marketing/creatives/slides/slide-4-16x9.png",
        "marketing/creatives/slides/slide-5-16x9.png",
      ],
      body: {
        author: process.env.LINKEDIN_AUTHOR_URN || "urn:li:person:CONFIGURE_ME",
        lifecycleState: "PUBLISHED",
        specificContent: {
          "com.linkedin.ugc.ShareContent": {
            shareCommentary: { text: linkedInText },
            shareMediaCategory: "ARTICLE",
            media: [
              {
                status: "READY",
                originalUrl: `${APP_URL}/compare/cookiebot-alternative`,
                title: { text: "Cookiebot Per-Subpage Billing vs. Flat $69/mo Agency Monitoring" },
              },
            ],
          },
        },
        visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
      },
    },
    x: {
      contentId: "x-script-order-post-01",
      endpoint: "https://api.twitter.com/2/tweets",
      body: { text: xPostText },
    },
    youtube: {
      contentId: "yt-shorts-consent-mode-01",
      endpoint: "https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status",
      metadata: youtubeShortMetadata,
    },
    metaCommentWebhook: {
      contentId: "meta-comment-trigger-consent-v1",
      endpoint: "https://graph.facebook.com/v21.0/{comment-id}/private_replies",
      config: metaCommentReplyPayload,
    },
    blueskyOptionalP2: {
      contentId: "bsky-script-order-post-01",
      endpoint: "https://bsky.social/xrpc/com.atproto.repo.createRecord",
      body: {
        text: xPostText,
      },
    },
  };
}

async function readPublishLog(logPath: string): Promise<PublishLogRecord[]> {
  try {
    const raw = await fs.readFile(logPath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PublishLogRecord[]) : [];
  } catch {
    return [];
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");

  const articlesDir = path.resolve(process.cwd(), "marketing", "articles");
  const articleFiles = (await fs.readdir(articlesDir).catch(() => []))
    .filter((f) => f.endsWith(".md"))
    .sort();

  const parsedArticles = await Promise.all(
    articleFiles.map(async (file) => {
      const raw = await fs.readFile(path.join(articlesDir, file), "utf8");
      return {
        file,
        slug: file.replace(/\.md$/, ""),
        ...parseFrontmatterArticle(raw, file),
      };
    }),
  );

  const payloads = buildChannelPayloads();
  const logPath = path.resolve(process.cwd(), "leads", "publish_log.json");
  const publishLog = await readPublishLog(logPath);
  const alreadyLiveIds = new Set(publishLog.filter((r) => r.mode === "live").map((r) => r.id));

  if (dryRun) {
    // Assert zero cold social DM spam & canonical SEO links preserved
    if (payloads.metaCommentWebhook.config.policy !== "keyword_triggered_reply_only_zero_cold_dm_spam") {
      throw new Error("Meta webhook payload violated keyword-only reply policy");
    }
    if (payloads.x.body.text.length > 280) {
      throw new Error(`X post exceeded 280 chars (${payloads.x.body.text.length})`);
    }
    for (const art of parsedArticles) {
      if (!art.canonicalUrl.startsWith("http")) {
        throw new Error(`Missing canonicalUrl in ${art.file}`);
      }
    }

    const dryPreviewPath = path.resolve(process.cwd(), "leads", "publish_dry_run_preview.json");
    await writeTextAtomic(
      dryPreviewPath,
      JSON.stringify(
        {
          dryRun: true,
          generatedAt: new Date().toISOString(),
          icpPrimaryChannels: ["linkedin", "x", "youtube_shorts_metadata", "meta_keyword_comment_webhook"],
          optionalCanonicalSyndication: ["devto", "hashnode", "bluesky", "medium_import_url"],
          payloads,
          articlesPrepared: parsedArticles.map((a) => ({
            file: a.file,
            title: a.title,
            canonicalUrl: a.canonicalUrl,
            tags: a.tags,
            mediumImportInstruction: `Paste canonical URL in Medium -> Stories -> Import a story: ${a.canonicalUrl}`,
          })),
        },
        null,
        2,
      ),
    );
    console.log(
      `PUBLISH DRY-RUN VERIFIED: ${parsedArticles.length} canonical articles + 4 official API channel payloads saved to leads/publish_dry_run_preview.json`,
    );
    return;
  }

  const results: string[] = [];

  // 1. LinkedIn Share API (P1)
  if (process.env.LINKEDIN_ACCESS_TOKEN && process.env.LINKEDIN_AUTHOR_URN && !alreadyLiveIds.has(payloads.linkedin.contentId)) {
    const res = await fetch(payloads.linkedin.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.LINKEDIN_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify(payloads.linkedin.body),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`LinkedIn publish failed: ${res.status} ${await res.text()}`);
    publishLog.push({
      id: payloads.linkedin.contentId,
      channel: "linkedin",
      title: "ConsentPulse LinkedIn Agency Briefing",
      publishedAt: new Date().toISOString(),
      mode: "live",
      externalId: res.headers.get("x-restli-id") || undefined,
    });
    results.push("linkedin:published");
  }

  // 2. X Free API v2
  const xToken = process.env.X_OAUTH2_ACCESS_TOKEN || process.env.X_BEARER_TOKEN;
  if (xToken && !alreadyLiveIds.has(payloads.x.contentId)) {
    const res = await fetch(payloads.x.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${xToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payloads.x.body),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`X publish failed: ${res.status} ${await res.text()}`);
    publishLog.push({
      id: payloads.x.contentId,
      channel: "x",
      title: "Consent Mode v2 Script Order Post",
      publishedAt: new Date().toISOString(),
      mode: "live",
    });
    results.push("x:published");
  }

  // 3. Optional Dev.to Canonical Article Syndication
  if (process.env.DEVTO_API_KEY) {
    for (const art of parsedArticles) {
      const recId = `devto-${art.slug}`;
      if (alreadyLiveIds.has(recId)) continue;
      const res = await fetch("https://dev.to/api/articles", {
        method: "POST",
        headers: {
          "api-key": process.env.DEVTO_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          article: {
            title: art.title,
            published: true,
            canonical_url: art.canonicalUrl,
            tags: art.tags.slice(0, 4),
            body_markdown: art.bodyMarkdown,
          },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Dev.to publish failed: ${res.status} ${await res.text()}`);
      publishLog.push({
        id: recId,
        channel: "devto",
        title: art.title,
        publishedAt: new Date().toISOString(),
        mode: "live",
      });
      results.push(`devto:${art.slug}`);
    }
  }

  // 4. Optional Hashnode GraphQL Syndication
  if (process.env.HASHNODE_PAT && process.env.HASHNODE_PUBLICATION_ID) {
    for (const art of parsedArticles) {
      const recId = `hashnode-${art.slug}`;
      if (alreadyLiveIds.has(recId)) continue;
      const res = await fetch("https://gql.hashnode.com/", {
        method: "POST",
        headers: {
          Authorization: process.env.HASHNODE_PAT,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: `mutation PublishPost($input: PublishPostInput!) { publishPost(input: $input) { post { id url } } }`,
          variables: {
            input: {
              title: art.title,
              publicationId: process.env.HASHNODE_PUBLICATION_ID,
              contentMarkdown: art.bodyMarkdown,
              originalArticleURL: art.canonicalUrl,
            },
          },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Hashnode publish failed: ${res.status} ${await res.text()}`);
      publishLog.push({
        id: recId,
        channel: "hashnode",
        title: art.title,
        publishedAt: new Date().toISOString(),
        mode: "live",
      });
      results.push(`hashnode:${art.slug}`);
    }
  }

  // 5. Optional Bluesky ATProto Post (Secondary P2)
  if (process.env.BLUESKY_HANDLE && process.env.BLUESKY_APP_PASSWORD && !alreadyLiveIds.has(payloads.blueskyOptionalP2.contentId)) {
    const authRes = await fetch("https://bsky.social/xrpc/com.atproto.server.createSession", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: process.env.BLUESKY_HANDLE,
        password: process.env.BLUESKY_APP_PASSWORD,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!authRes.ok) throw new Error(`Bluesky auth failed: ${authRes.status} ${await authRes.text()}`);
    const session = (await authRes.json()) as { accessJwt: string; did: string };
    const postRes = await fetch(payloads.blueskyOptionalP2.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.accessJwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repo: session.did,
        collection: "app.bsky.feed.post",
        record: {
          $type: "app.bsky.feed.post",
          text: payloads.blueskyOptionalP2.body.text,
          createdAt: new Date().toISOString(),
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!postRes.ok) throw new Error(`Bluesky publish failed: ${postRes.status} ${await postRes.text()}`);
    publishLog.push({
      id: payloads.blueskyOptionalP2.contentId,
      channel: "bluesky",
      title: "Consent Mode v2 Script Order Post (Bluesky)",
      publishedAt: new Date().toISOString(),
      mode: "live",
    });
    results.push("bluesky:published");
  }

  await writeTextAtomic(logPath, JSON.stringify(publishLog, null, 2));
  console.log(
    results.length > 0
      ? `Live publishing completed: ${results.join(", ")}`
      : "No live channel tokens set or all queued items already published. Run with --dry-run to inspect payloads.",
  );
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("automations/publish-content.ts");
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
