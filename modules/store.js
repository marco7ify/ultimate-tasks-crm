(() => {
  'use strict';

  const adapter = {
    core: null,
    attach(coreStore) {
      this.core = coreStore;
      // Forward all store methods and fields so new modules can use a stable
      // adapter API while legacy code still owns persistence internals.
      return new Proxy(this, {
        get(target, prop) {
          if (prop in target) return target[prop];
          const v = target.core?.[prop];
          return typeof v === 'function' ? v.bind(target.core) : v;
        },
        set(target, prop, value) {
          if (prop in target) {
            target[prop] = value;
            return true;
          }
          if (target.core) {
            target.core[prop] = value;
            return true;
          }
          return false;
        }
      });
    },
    isReady() {
      return !!this.core;
    },
    get currentUser() {
      return this.core?.getCurrentUser?.() || null;
    },
    get items() {
      return this.core?.items || [];
    },
    get projects() {
      return this.core?.projects || [];
    },
    saveDebounced(...keys) {
      this.core?.saveDebounced?.(...keys);
    },
    getTasksForUser(userId) {
      return this.items.filter((i) => i.assigneeId === userId && !i.archived);
    },
    getProjectTasks(projectId) {
      return this.items.filter((i) => i.pid === projectId && !i.archived);
    },
    getActiveItems() {
      return this.items.filter((i) => !i.done && !i.archived);
    },
    searchItems(query) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return this.items;
      return this.items.filter((i) => {
        const text = String(i.text || '').toLowerCase();
        const details = String(i.details || '').toLowerCase();
        return text.includes(q) || details.includes(q);
      });
    }
  };

  window.CRMStoreAdapter = adapter;
})();
