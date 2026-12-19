/**
 * 用注音／拼音輸入中文時，按 Enter 是「選字」，不是「送出」。
 * Chrome 會把這個 Enter 標成 isComposing；Safari 則先結束選字、再送出 keyCode 229 的 Enter。
 * 在最外層（capture 階段）攔下這種 Enter，所有「按 Enter 就新增／儲存」的欄位與表單都不會被誤觸。
 */
export function installImeEnterGuard(target: Window = window): () => void {
  let composedAt = -Infinity;
  const onCompositionEnd = () => (composedAt = Date.now());
  const onKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    const composing = e.isComposing || e.keyCode === 229 || Date.now() - composedAt < 50;
    if (!composing) return;
    e.stopImmediatePropagation();
    e.preventDefault(); // 也擋住表單「按 Enter 送出」
  };
  target.addEventListener('compositionend', onCompositionEnd, true);
  target.addEventListener('keydown', onKeydown, true);
  return () => {
    target.removeEventListener('compositionend', onCompositionEnd, true);
    target.removeEventListener('keydown', onKeydown, true);
  };
}
