(() => {
  'use strict';

  const delegationsDomain = {
    outgoing(store, userId) {
      return store?.getDelegatedByMe?.(userId) || [];
    },
    incoming(store, userId) {
      return store?.getDelegatedToMe?.(userId) || [];
    }
  };

  window.CRMDomain = window.CRMDomain || {};
  window.CRMDomain.delegations = delegationsDomain;
})();
