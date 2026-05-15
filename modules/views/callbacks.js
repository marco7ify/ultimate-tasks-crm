(() => {
  'use strict';

  const callbacksView = {
    renderRows(rows = []) {
      if (!rows.length) return '<div class="empty-state">No callbacks</div>';
      return rows.map((r) => `<div class="callback-row">${window.CRMUtils.escapeHtml(r.contactName || 'Unknown')}</div>`).join('');
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.callbacks = callbacksView;
})();
