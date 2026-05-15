(() => {
  'use strict';

  const projectView = {
    renderSummary(project, health) {
      if (!project) return '<div class="empty">Project not found</div>';
      return `
        <div class="project-summary-card">
          <h3>${window.CRMUtils.escapeHtml(project.name || 'Untitled Project')}</h3>
          <p>${health.done}/${health.total} done · ${health.overdue} overdue · ${health.blocked} blocked</p>
        </div>
      `;
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.project = projectView;
})();
