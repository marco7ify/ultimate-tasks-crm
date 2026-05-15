(() => {
  'use strict';

  const teamView = {
    renderMembers(members = []) {
      return members.map((member) => `
        <div class="team-card" data-user-id="${member.id}">
          <div class="team-name">${window.CRMUtils.escapeHtml(member.name || 'Unknown')}</div>
          <div class="team-role">${window.CRMUtils.escapeHtml(window.CRMUtils.getRoleLabel(member.role))}</div>
        </div>
      `).join('');
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.team = teamView;
})();
