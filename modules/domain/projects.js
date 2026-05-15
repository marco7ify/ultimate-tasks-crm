(() => {
  'use strict';

  const projectsDomain = {
    getProjectHealth(store, projectId) {
      const tasks = (store?.items || []).filter((t) => t.pid === projectId && !t.archived);
      const today = window.CRMUtils?.getToday?.() || new Date().toISOString().split('T')[0];
      const total = tasks.length;
      const done = tasks.filter((t) => t.done).length;
      const overdue = tasks.filter((t) => !t.done && t.date && t.date < today).length;
      const blocked = tasks.filter((t) => !t.done && t.status === 'blocked').length;
      return {
        total,
        done,
        pending: total - done,
        overdue,
        blocked,
        progress: total ? Math.round((done / total) * 100) : 0
      };
    },
    createProject(store, project) {
      if (!store?.projects) return null;
      const next = { id: `p${Date.now()}`, createdAt: Date.now(), ...project };
      store.projects.push(next);
      store.saveDebounced?.('projects');
      return next;
    }
  };

  window.CRMDomain = window.CRMDomain || {};
  window.CRMDomain.projects = projectsDomain;
})();
