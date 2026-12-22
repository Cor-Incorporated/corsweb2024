/**
 * Worker の入口。named export を載せない（schema 定数は handler にしない）。
 */
import { DAILY_CRON, purgeExpiredGriftIntakes, runDailyCheck } from './daily-check';
import type { RelayEnv } from './env';
import { handleRelayRequest } from './relay';
import { requestGriftEmailRetry, retryDueNotices } from './retry';

export default {
  fetch(request: Request, env: RelayEnv): Promise<Response> {
    return handleRelayRequest(request, env);
  },

  async scheduled(event: Pick<ScheduledController, 'cron' | 'scheduledTime'>, env: RelayEnv): Promise<void> {
    const now = Math.floor(event.scheduledTime / 1000);
    if (event.cron === DAILY_CRON) {
      await runDailyCheck(env, now);
      await purgeExpiredGriftIntakes(env, now);
      return;
    }
    await retryDueNotices(env, now);
    await requestGriftEmailRetry(env);
  },
};
