// 資料のリンクを押した回数だけを数える。表示・保存の成否や相談の送信とは別に扱う。
export function recordMaterialClick(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return;
  const kind = event.target.closest<HTMLAnchorElement>('a[data-company-material]')?.dataset.companyMaterial;
  if (kind !== 'slides' && kind !== 'pdf') return;
  const { gtag } = window as Window & { gtag?: (...args: unknown[]) => void };
  if (typeof gtag !== 'function') return;
  try {
    gtag('event', kind === 'slides' ? 'company_slides_click' : 'company_pdf_click');
  } catch {
    // 計測が使えなくてもリンクの操作を妨げない。
  }
}
