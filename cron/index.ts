// The reminders Worker: every 5 minutes, sends any push reminders that are
// due (server/push.ts). It has no web address; it only runs on its schedule.
import { runReminders } from '../server/push';

interface CronEnv { DB: D1Database; APP_URL?: string }

export default {
  async scheduled(_event: ScheduledController, env: CronEnv, ctx: ExecutionContext) {
    ctx.waitUntil(runReminders(env).then((r) => r.sent && console.log(`sent ${r.sent}`)));
  },
};
