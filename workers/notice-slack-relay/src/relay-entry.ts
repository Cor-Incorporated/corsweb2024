/**
 * workerd 試験・bundle 用 entry。named export を載せない（schema 定数は handler にしない）。
 */
import { handleRelayRequest } from './relay';
import type { RelayEnv } from './env';

export default {
  fetch(request: Request, env: RelayEnv): Promise<Response> {
    return handleRelayRequest(request, env);
  },
};