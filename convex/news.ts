import {
  ActionCtx,
  action,
  internalAction,
  internalMutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

// RSS sources. Items from all of them are merged and the newest kept, so one
// source going stale or offline doesn't freeze the bulletins.
// (Checked Oct 2026: the old FMT / Malay Mail health feeds return 404 and the
// MOH feed returns 403 to automated requests, so they were replaced.)
const RSS_FEEDS = [
  // Free Malaysia Today — Health (includes media:content images)
  "https://cms.freemalaysiatoday.com/category/leisure/health/feed/",
  // CodeBlue — Malaysian health news
  "https://codeblue.galencentre.org/feed/",
  // Google News — Malaysian health ministry news from the last 7 days (no images)
  "https://news.google.com/rss/search?q=(kementerian+kesihatan+OR+%22health+ministry%22+OR+KKM)+malaysia+when:7d&hl=en-MY&gl=MY&ceid=MY:en",
];

const MAX_ITEMS_PER_FETCH = 20;

type ParsedItem = {
  guid: string;
  title: string;
  description: string;
  link: string;
  pubDateMs: number;
  imageUrl?: string;
};

function extractCdata(xml: string, tag: string): string {
  const re = new RegExp(
    `<${tag}[^>]*>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${tag}>`,
    "i"
  );
  const m = xml.match(re);
  return (m?.[1] ?? m?.[2] ?? "").trim();
}

function stripHtml(html: string): string {
  // Decode entities first so encoded tags become real tags, then strip both passes
  const decoded = html
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#\d+;/g, "")
    .replace(/&nbsp;/g, " ");
  return decoded
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRssItems(xml: string, fallbackMs: number): ParsedItem[] {
  const items: ParsedItem[] = [];
  const re = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  let m: RegExpExecArray | null;

  while ((m = re.exec(xml)) !== null) {
    const chunk = m[1];
    const title = extractCdata(chunk, "title");
    const link = extractCdata(chunk, "link") || extractCdata(chunk, "guid");
    if (!title || !link) continue;

    const description = stripHtml(extractCdata(chunk, "description")).slice(0, 400);
    const pubDateStr = extractCdata(chunk, "pubDate");
    const parsed = pubDateStr ? new Date(pubDateStr).getTime() : NaN;
    const pubDateMs = isNaN(parsed) ? fallbackMs : parsed;
    const guid = extractCdata(chunk, "guid") || link;

    const enclosure = /enclosure[^>]+url="([^"]+)"/i.exec(chunk)?.[1];
    const media = /media:content[^>]+url="([^"]+)"/i.exec(chunk)?.[1];
    const imgSrc = /<img[^>]+src="([^"]+)"/i.exec(chunk)?.[1];
    const imageUrl = enclosure ?? media ?? imgSrc;

    items.push({ guid, title, description, link, pubDateMs, ...(imageUrl ? { imageUrl } : {}) });
  }

  return items;
}


async function tryFetchFeed(url: string, fallbackMs: number): Promise<ParsedItem[]> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; ResQMe/1.0)",
      "Accept": "application/rss+xml, application/xml, text/xml, */*",
    },
  });
  if (!res.ok) {
    console.error(`[news] HTTP ${res.status} from ${url}`);
    return [];
  }
  const xml = await res.text();
  const items = parseRssItems(xml, fallbackMs);
  console.log(`[news] parsed ${items.length} items from ${url}`);
  return items;
}

async function doFetchAndStore(ctx: ActionCtx): Promise<void> {
  const fetchedAt = Date.now();
  const results = await Promise.all(
    RSS_FEEDS.map((url) =>
      tryFetchFeed(url, fetchedAt).catch((err) => {
        console.error(`[news] fetch error for ${url}:`, err);
        return [] as ParsedItem[];
      }),
    ),
  );

  // Merge all sources, drop duplicates, newest first (feeds such as Google News
  // are ordered by relevance, which kept returning the same old articles)
  const seen = new Set<string>();
  const items = results
    .flat()
    .filter((item) => !seen.has(item.guid) && seen.add(item.guid))
    .sort((a, b) => b.pubDateMs - a.pubDateMs)
    .slice(0, MAX_ITEMS_PER_FETCH);

  if (items.length === 0) {
    console.error("[news] all RSS sources returned 0 items");
    return;
  }
  await ctx.runMutation(internal.news.storeNewsItems, { items, fetchedAt });
}

export const storeNewsItems = internalMutation({
  args: {
    items: v.array(
      v.object({
        guid:        v.string(),
        title:       v.string(),
        description: v.string(),
        link:        v.string(),
        pubDateMs:   v.number(),
        imageUrl:    v.optional(v.string()),
      })
    ),
    fetchedAt: v.number(),
  },
  handler: async (ctx, { items, fetchedAt }) => {
    for (const item of items) {
      const existing = await ctx.db
        .query("healthNews")
        .withIndex("by_guid", (q) => q.eq("guid", item.guid))
        .unique();
      if (!existing) {
        await ctx.db.insert("healthNews", { ...item, fetchedAt });
      } else {
        const badImage = existing.imageUrl && existing.imageUrl.includes("google.com");
        if (badImage || (!existing.imageUrl && item.imageUrl)) {
          await ctx.db.patch(existing._id, { imageUrl: item.imageUrl });
        }
      }
    }
  },
});

// Called by the cron job every 6 hours
export const fetchNewsForCron = internalAction({
  args: {},
  handler: async (ctx) => doFetchAndStore(ctx),
});

// Called by the client on first load when DB is empty
export const refreshNews = action({
  args: {},
  handler: async (ctx) => doFetchAndStore(ctx),
});

export const getLatestNews = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("healthNews")
      .withIndex("by_pubDateMs")
      .order("desc")
      .take(10);
  },
});
