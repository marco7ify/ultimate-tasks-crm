(() => {
  'use strict';

  const roleHierarchy = { upper: 4, manager: 3, lead: 2, employee: 1 };
  const roleLabels = {
    upper: 'Upper Management',
    manager: 'Manager',
    lead: 'Lead',
    employee: 'Employee'
  };
  const roleColors = {
    upper: 'var(--role-upper)',
    manager: 'var(--role-manager)',
    lead: 'var(--role-lead)',
    employee: 'var(--role-employee)'
  };

  const CRMUtils = {
    escapeHtml(text) {
      if (!text) return '';
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    },
    hexToRgba(hex, alpha) {
      if (!hex) return `rgba(100,100,100,${alpha})`;
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    },
    getToday() {
      return new Date().toISOString().split('T')[0];
    },
    getWeekEnd() {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      return d.toISOString().split('T')[0];
    },
    getInitials(name) {
      if (!name) return '?';
      return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    },
    getRoleLevel(role) {
      return roleHierarchy[role] || 1;
    },
    getRoleLabel(role) {
      return roleLabels[role] || 'Employee';
    },
    getRoleColor(role) {
      return roleColors[role] || 'var(--role-employee)';
    },
    canDelegate(fromRole, toRole) {
      return this.getRoleLevel(fromRole) >= this.getRoleLevel(toRole);
    },
    canManageProject(user, project) {
      if (!user || !project) return false;
      if (project.createdById === user.id) return true;
      return this.getRoleLevel(user.role) >= 3;
    },
    debounce(fn, wait = 200) {
      let t = null;
      return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), wait);
      };
    }
  };

  window.CRMUtils = CRMUtils;
})();
