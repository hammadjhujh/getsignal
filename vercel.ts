import { type VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  crons: [
    // Sweep every 6 hours; per-source intervalMin decides what is actually due.
    { path: "/api/cron/monitor", schedule: "0 */6 * * *" },
  ],
};

export default config;
