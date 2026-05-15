(() => {
  'use strict';

  const escalationsView = {
    renderList(items = []) {
      if (!items.length) return '<div class="empty-state">No escalations</div>';
      return items.map((e) => `<div class="escalation-row">${window.CRMUtils.escapeHtml(e.reason || 'Escalation')}</div>`).join('');
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.escalations = escalationsView;
})();
