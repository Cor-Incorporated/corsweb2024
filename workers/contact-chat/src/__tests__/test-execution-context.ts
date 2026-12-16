/** Vitest で Workers の `waitUntil` 背景タスクを待つ ExecutionContext の代役。 */
export type TestExecutionContext = ExecutionContext & {
  drainBackground(): Promise<void>;
};

export function createTestExecutionContext(): TestExecutionContext {
  const pending: Promise<unknown>[] = [];
  // 代役は waitUntil と passThroughOnException だけ。runtime の exports/props/tracing/abort はこの試験で使わない。
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
    passThroughOnException() {},
  } as ExecutionContext;
  return Object.assign(ctx, {
    async drainBackground(): Promise<void> {
      if (pending.length === 0) return;
      await Promise.allSettled(pending);
    },
  });
}
