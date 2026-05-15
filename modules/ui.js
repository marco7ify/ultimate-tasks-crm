(() => {
  'use strict';

  const uiModule = {
    debounceInput(inputEl, fn, delay = 180) {
      if (!inputEl) return;
      const debounced = window.CRMUtils.debounce((v) => fn(v), delay);
      inputEl.addEventListener('input', () => debounced(inputEl.value));
    },
    setFieldError(fieldEl, msg) {
      if (!fieldEl) return;
      fieldEl.setAttribute('aria-invalid', 'true');
      let help = fieldEl.parentElement?.querySelector('.field-error');
      if (!help) {
        help = document.createElement('div');
        help.className = 'field-error';
        help.setAttribute('role', 'alert');
        fieldEl.parentElement?.appendChild(help);
      }
      help.textContent = msg;
    },
    clearFieldError(fieldEl) {
      if (!fieldEl) return;
      fieldEl.removeAttribute('aria-invalid');
      const help = fieldEl.parentElement?.querySelector('.field-error');
      if (help) help.remove();
    },
    renderSkeleton(hostEl, rows = 4) {
      if (!hostEl) return;
      hostEl.innerHTML = Array.from({ length: rows }).map(() => '<div class="skeleton-row"></div>').join('');
    }
  };

  window.CRMUIModule = uiModule;
})();
