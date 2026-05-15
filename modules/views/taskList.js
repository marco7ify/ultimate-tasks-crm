(() => {
  'use strict';

  const taskListView = {
    render(tasks = []) {
      return tasks.map((task) => `
        <div class="task-item" data-item-id="${task.id}">
          <div class="task-item-title">${window.CRMUtils.escapeHtml(task.text || 'Untitled task')}</div>
          <div class="task-item-meta">${window.CRMUtils.escapeHtml(task.date || 'No due date')}</div>
        </div>
      `).join('');
    }
  };

  window.CRMViews = window.CRMViews || {};
  window.CRMViews.taskList = taskListView;
})();
