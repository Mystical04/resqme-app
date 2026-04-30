import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "fetch MOH Malaysia health news",
  { hours: 6 },
  internal.news.fetchNewsForCron,
  {}
);

export default crons;
