import {
  ActionCtx,
  action,
  internalAction,
  internalMutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

// Ordered list of RSS sources to try. First one that returns items wins.
// Prefer feeds that embed images via <media:content> or <enclosure> tags.
const RSS_FEEDS = [
  // Free Malaysia Today — Health (WordPress, includes media:content images)
  "https://www.freemalaysiatoday.com/category/health/feed/",
  // Malay Mail — Health (WordPress, includes media:content images)
  "https://www.malaymail.com/feed?category=health",
  // MOH Malaysia official press releases
  "https://www.moh.gov.my/index.php/component/k2/itemlist/category/95?format=feed&type=rss",
  // Google News RSS — no images available server-side, text-only fallback
  "https://news.google.com/rss/search?q=kementerian+kesihatan+malaysia+OR+%22MOH+Malaysia%22+health&hl=en-MY&gl=MY&ceid=MY:en",
];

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
  for (const url of RSS_FEEDS) {
    try {
      const items = await tryFetchFeed(url, fetchedAt);
      if (items.length > 0) {
        await ctx.runMutation(internal.news.storeNewsItems, {
          items: items.slice(0, 20),
          fetchedAt,
        });
        return;
      }
    } catch (err) {
      console.error(`[news] fetch error for ${url}:`, err);
    }
  }
  console.error("[news] all RSS sources returned 0 items");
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
