// Global tactile UI feedback & required-field shake/red validation
export function initGlobalUiFeedback(notifyError?: (msg: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let batchTimer: ReturnType<typeof setTimeout> | null = null;
  let firstInvalid: HTMLElement | null = null;
  let invalidCount = 0;

  const triggerShake = (el: HTMLElement) => {
    el.classList.add('cs-field-invalid');
    el.setAttribute('aria-invalid', 'true');
    el.classList.remove('cs-shake');
    void el.offsetWidth;
    el.classList.add('cs-shake');
  };

  const onInvalid = (e: Event) => {
    const target = e.target;
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }
    e.preventDefault();
    triggerShake(target);
    invalidCount++;
    if (!firstInvalid) firstInvalid = target;

    if (batchTimer) clearTimeout(batchTimer);
    batchTimer = setTimeout(() => {
      const el = firstInvalid;
      const count = invalidCount;
      firstInvalid = null;
      invalidCount = 0;
      batchTimer = null;

      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus({ preventScroll: true });
      }
      if (notifyError) {
        const msg =
          count > 1
            ? `กรุณากรอกข้อมูลในช่องที่จำเป็นให้ครบถ้วน (${count} ช่อง)`
            : 'กรุณากรอกข้อมูลในช่องที่จำเป็นให้ครบถ้วน';
        notifyError(msg);
      }
    }, 40);
  };

  const onFieldEdit = (e: Event) => {
    const target = e.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      if (target.classList.contains('cs-field-invalid') && target.checkValidity()) {
        target.classList.remove('cs-field-invalid', 'cs-shake');
        target.removeAttribute('aria-invalid');
      }
    }
  };

  window.addEventListener('invalid', onInvalid, true);
  window.addEventListener('input', onFieldEdit, true);
  window.addEventListener('change', onFieldEdit, true);

  return () => {
    if (batchTimer) clearTimeout(batchTimer);
    window.removeEventListener('invalid', onInvalid, true);
    window.removeEventListener('input', onFieldEdit, true);
    window.removeEventListener('change', onFieldEdit, true);
  };
}
