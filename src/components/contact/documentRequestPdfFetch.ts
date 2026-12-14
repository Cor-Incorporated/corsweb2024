// 受付成功後にブラウザへ PDF 取得を開始する。端末への保存完了は記録・保証しない。
// DocumentRequestForm.astro の inline script と同じ手順を保つ（契約テストの対象）。
export function startDocumentPdfFetch(
  url: string,
  doc: Pick<Document, 'createElement' | 'body'> = document,
): boolean {
  const href = typeof url === 'string' ? url.trim() : '';
  if (!href) return false;
  const anchor = doc.createElement('a');
  anchor.href = href;
  anchor.download = '';
  anchor.rel = 'noopener';
  doc.body.appendChild(anchor);
  anchor.click();
  if (typeof anchor.remove === 'function') anchor.remove();
  else anchor.parentNode?.removeChild(anchor);
  return true;
}