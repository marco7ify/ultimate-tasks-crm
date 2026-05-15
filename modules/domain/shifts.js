(() => {
  'use strict';

  const shiftsDomain = {
    getAssignmentsForDate(store, isoDate) {
      const rows = store?.shiftAssignments || [];
      return rows.filter((a) => a.startDate <= isoDate && (!a.endDate || a.endDate >= isoDate));
    },
    getPatternsForUser(store, userId) {
      const rows = store?.shiftPatterns || [];
      return rows.filter((p) => p.userId === userId);
    }
  };

  window.CRMDomain = window.CRMDomain || {};
  window.CRMDomain.shifts = shiftsDomain;
})();
