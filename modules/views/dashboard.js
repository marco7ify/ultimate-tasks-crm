(() => {
  'use strict';

  const dashboardView = {
    renderKpis(kpis = {}) {
      return `
        <div class="kpi-strip">
          <div class="kpi-cell"><strong>${kpis.total || 0}</strong><span>Total</span></div>
          <div class="kpi-cell"><strong>${kpis.pending || 0}</strong><span>Pending</span></div>
          <div class="kpi-cell"><strong>${kpis.done || 0}</strong><span>Done</span></div>
        </div>
      `;
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.dashboard = dashboardView;
})();
