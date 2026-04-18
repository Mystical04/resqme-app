import { query } from "./_generated/server";

/**
 * Returns all active alerts, joined with the victim's display name.
 * Capped at 50 — active alerts should never grow unbounded in practice.
 */
export const listActive = query({
  args: {},
  handler: async (ctx) => {
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(50);

    return await Promise.all(
      alerts.map(async (alert) => {
        const victim = await ctx.db.get(alert.victimId);
        return {
          ...alert,
          victimName: victim?.name ?? "Unknown",
        };
      }),
    );
  },
});
