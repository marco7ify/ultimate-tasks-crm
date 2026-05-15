(() => {
  'use strict';

  const defaultState = {
    currentView: 'tasks',
    currentFilter: 'all',
    currentProjectId: null,
    currentProjectFilter: 'all',
    viewingUserId: null,
    userTasksFilter: 'all',
    viewMode: 'list',
    searchQuery: '',
    editingItemId: null,
    userDropdownOpen: false,
    selectedTasks: [],
    viewingTaskDetails: null,
    notificationPanelOpen: false,
    advancedSearchCriteria: {},
    sidebarExpanded: { workspace: true, team: true, projects: true },
    escalationFilter: 'pending',
    quickActionsTarget: null,
    quickActionsPosition: { x: 0, y: 0 },
    notesNotebookId: null,
    notesPageId: null,
    _notesSaveTimer: null,
    delegationSubFilter: 'all',
    delegationSortBy: 'recent',
    teamShiftFilter: '',
    teamRoleFilter: '',
    teamOnlyReports: false,
    teamHideEmpty: false,
    shiftBoardFilter: '',
    teamViewSettings: { visibleShifts: [] },
    calendarMonth: null,
    projectAssigneeFilter: '',
    projectSortBy: '',
    undoStack: [],
    teamWorkspace: {
      mode: 'cards',
      search: '',
      overloadedOnly: false,
      projectFilter: '',
      rowsSortBy: 'utilization',
      rowsSortDir: 'desc',
      rowsExpanded: {},
      timelineRange: 14,
      timelineStart: null
    },
    callbacksView: {
      scope: 'mine',
      status: 'active',
      search: '',
      assigneeFilter: '',
      shiftFilter: '',
      dateFilter: '',
      dismissedAlertIds: []
    },
    shiftWorkspace: {
      mode: 'day',
      date: null,
      weekStart: null,
      search: '',
      roleFilter: '',
      shiftFilter: '',
      showUnassignedOnly: false,
      selectedUsers: []
    }
  };

  const deepClone = (obj) => JSON.parse(JSON.stringify(obj));

  window.CRMStateFactory = {
    defaultState,
    createState() {
      return deepClone(defaultState);
    }
  };
})();
