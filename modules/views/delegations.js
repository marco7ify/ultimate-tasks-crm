(() => {
  'use strict';

  const delegationsView = {
    renderList(items = []) {
      if (!items.length) return '<div class="empty-state">No delegations found</div>';
      return items.map((item) => `<div class="delegation-row">${window.CRMUtils.escapeHtml(item.text || '')}</div>`).join('');
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.delegations = delegationsView;
})();
