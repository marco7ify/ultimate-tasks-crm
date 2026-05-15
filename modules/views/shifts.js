(() => {
  'use strict';

  const shiftsView = {
    renderAssignments(assignments = []) {
      if (!assignments.length) return '<div class="empty-state">No assignments</div>';
      return assignments.map((a) => `<div class="shift-row">${window.CRMUtils.escapeHtml(a.startDate || '')}</div>`).join('');
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.shifts = shiftsView;
})();
