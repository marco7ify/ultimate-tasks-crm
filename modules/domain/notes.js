(() => {
  'use strict';

  const notesDomain = {
    getNotebook(store, notebookId) {
      return (store?.notesNotebooks || []).find((n) => String(n.id) === String(notebookId)) || null;
    },
    getPage(store, notebookId, pageId) {
      const notebook = this.getNotebook(store, notebookId);
      if (!notebook) return null;
      return (notebook.pages || []).find((p) => String(p.id) === String(pageId)) || null;
    }
  };

  window.CRMDomain = window.CRMDomain || {};
  window.CRMDomain.notes = notesDomain;
})();
