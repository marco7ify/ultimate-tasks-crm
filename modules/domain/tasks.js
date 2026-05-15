(() => {
  'use strict';

  const tasksDomain = {
    filterTasks(items, { status = 'all', assigneeId = '', projectId = '' } = {}) {
      return (items || []).filter((task) => {
        if (projectId && task.pid !== projectId) return false;
        if (assigneeId && task.assigneeId !== assigneeId) return false;
        if (status === 'done') return !!task.done;
        if (status === 'active') return !task.done && !task.archived;
        if (status === 'overdue') {
          const today = window.CRMUtils?.getToday?.() || new Date().toISOString().split('T')[0];
          return !task.done && task.date && task.date < today;
        }
        return true;
      });
    },
    searchTasks(items, query) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return items || [];
      return (items || []).filter((task) => {
        const text = String(task.text || '').toLowerCase();
        const details = String(task.details || '').toLowerCase();
        return text.includes(q) || details.includes(q);
      });
    },
    toggleComplete(store, taskId, done) {
      const item = (store?.items || []).find((t) => String(t.id) === String(taskId));
      if (!item) return false;
      item.done = !!done;
      item.updatedAt = Date.now();
      store.saveDebounced?.('items');
      return true;
    },
    setPriority(store, taskId, priority) {
      const item = (store?.items || []).find((t) => String(t.id) === String(taskId));
      if (!item) return false;
      item.priority = priority;
      item.updatedAt = Date.now();
      store.saveDebounced?.('items');
      return true;
    }
  };

  window.CRMDomain = window.CRMDomain || {};
  window.CRMDomain.tasks = tasksDomain;
})();
