/** binding fetch が AbortSignal を尊重する（試験用 fake transport）。 */

export function throwIfAborted(signal: AbortSignal | null | undefined): void {
  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }
}

export function waitForAbort(signal: AbortSignal | null | undefined): Promise<never> {
  throwIfAborted(signal);
  if (!signal) {
    return new Promise(() => {
      /* ハング（試験で signal 必須） */
    });
  }
  return new Promise((_resolve, reject) => {
    signal.addEventListener(
      'abort',
      () => {
        const reason = signal.reason;
        if (reason instanceof DOMException && reason.name === 'TimeoutError') {
          reject(reason);
          return;
        }
        reject(new DOMException('The operation timed out.', 'TimeoutError'));
      },
      { once: true },
    );
  });
}