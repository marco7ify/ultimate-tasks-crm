(() => {
  'use strict';

  const escalationsDomain = {
    pendingForUser(store, userId) {
      const list = store?.escalations || [];
      return list.filter((e) => e.toUserId === userId && e.status === 'pending');
    },
    sentByUser(store, userId) {
      const list = store?.escalations || [];
      return list.filter((e) => e.fromUserId === userId);
    }
  };

  window.CRMDomain = window.CRMDomain || {};
  window.CRMDomain.escalations = escalationsDomain;
})();
