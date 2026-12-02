import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "fetch MOH Malaysia health news",
  { hours: 6 },
  internal.news.fetchNewsForCron,
  {}
);

crons.daily(
  "delete old contact alerts",
  { hourUTC: 19, minuteUTC: 0 }, // 3 AM Malaysia time
  internal.contactAlerts.cleanup,
  {}
);

crons.daily(
  "remind verified responders before their certificate expires",
  { hourUTC: 1, minuteUTC: 0 }, // 9 AM Malaysia time
  internal.certifications.remindExpiring,
  {}
);

export default crons;
