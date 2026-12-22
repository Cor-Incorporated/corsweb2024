// 「友だち追加」を押した回数だけを数える。追加が済んだかは LINE の管理画面でしか分からない。
export function recordLineAddClick(event: MouseEvent): void {
  if (!(event.target instanceof Element) || !event.target.closest('a[data-line-add]')) return;
  const { gtag } = window as Window & { gtag?: (...args: unknown[]) => void };
  if (typeof gtag !== 'function') return;
  try {
    gtag('event', 'line_add_click');
  } catch {
    // 計測が使えなくてもリンクの操作を妨げない。
  }
}
