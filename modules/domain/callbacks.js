(() => {
  'use strict';

  const callbacksDomain = {
    byStatus(store, status) {
      const list = store?.callbacks || [];
      if (!status || status === 'all') return list;
      if (status === 'active') return list.filter((c) => c.status === 'pending' || c.status === 'rescheduled');
      return list.filter((c) => c.status === status);
    },
    overdue(store) {
      const today = window.CRMUtils?.getToday?.() || new Date().toISOString().split('T')[0];
      const list = store?.callbacks || [];
      return list.filter((c) => c.status === 'pending' && c.shiftDate && c.shiftDate < today);
    }
  };

  window.CRMDomain = window.CRMDomain || {};
  window.CRMDomain.callbacks = callbacksDomain;
})();
