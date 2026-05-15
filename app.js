(function() {
  'use strict';
  const EventBus = window.CRMEvents?.bus || null;

  // ========== UTILITIES ==========
  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function hexToRgba(hex, alpha) {
    if (!hex) return `rgba(100,100,100,${alpha})`;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function getToday() {
    return new Date().toISOString().split('T')[0];
  }

  function getWeekEnd() {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }

  function getInitials(name) {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  }

  function getRoleColor(role) {
    const colors = {
      upper: 'var(--role-upper)',
      manager: 'var(--role-manager)',
      lead: 'var(--role-lead)',
      employee: 'var(--role-employee)'
    };
    return colors[role] || 'var(--role-employee)';
  }

  function getRoleLabel(role) {
    const labels = {
      upper: 'Upper Management',
      manager: 'Manager',
      lead: 'Lead',
      employee: 'Employee'
    };
    return labels[role] || 'Employee';
  }

  function getRoleLevel(role) {
    const hierarchy = { upper: 4, manager: 3, lead: 2, employee: 1 };
    return hierarchy[role] || 1;
  }

  function canDelegate(fromRole, toRole) {
    return getRoleLevel(fromRole) >= getRoleLevel(toRole);
  }

  function canManageProject(user, project) {
    if (project.createdById === user.id) return true;
    if (getRoleLevel(user.role) >= 3) return true; // managers and above
    return false;
  }

  function syncRecurUI(selectEl, optionsEl, weeklyEl, monthlyEl) {
    if (!selectEl || !optionsEl) return;
    const val = selectEl.value;
    if (val === 'none') {
      optionsEl.classList.remove('visible');
      if (weeklyEl) { weeklyEl.classList.add('hidden'); weeklyEl.style.display = 'none'; }
      if (monthlyEl) { monthlyEl.classList.add('hidden'); monthlyEl.style.display = 'none'; }
      return;
    }
    optionsEl.classList.add('visible');
    if (val === 'weekly') {
      if (weeklyEl) { weeklyEl.classList.remove('hidden'); weeklyEl.style.display = 'flex'; }
      if (monthlyEl) { monthlyEl.classList.add('hidden'); monthlyEl.style.display = 'none'; }
    } else if (val === 'monthly') {
      if (monthlyEl) { monthlyEl.classList.remove('hidden'); monthlyEl.style.display = 'flex'; }
      if (weeklyEl) { weeklyEl.classList.add('hidden'); weeklyEl.style.display = 'none'; }
    } else {
      if (weeklyEl) { weeklyEl.classList.add('hidden'); weeklyEl.style.display = 'none'; }
      if (monthlyEl) { monthlyEl.classList.add('hidden'); monthlyEl.style.display = 'none'; }
    }
  }

  // ========== DATA STORE ==========
  const Store = {
    users: [],
    items: [],
    projects: [],
    comments: [], // { id, itemId, userId, text, createdAt }
    activities: [], // { id, itemId, userId, action, details, createdAt }
    notifications: [], // { id, userId, type, message, itemId, read, createdAt }
    templates: [], // { id, name, type, priority, recurrence, recurDetails, createdAt }
    savedFilters: [], // { id, name, criteria, createdAt, createdBy }
    savedTeamViews: [], // { id, name, filters } — persisted Team Workspace presets
    shifts: [], // { id, name, startHour, endHour, color, description, createdAt }
    shiftAssignments: [], // { id, userId, shiftId, startDate, endDate, createdAt }
    shiftPatterns: [], // { id, userId, shiftId, daysOfWeek:[0..6 Sun-Sat], startDate, endDate?, createdAt }
    callbacks: [], /* {
      id, contactName, contactPhone, contactEmail?, reason, notes?,
      assigneeId, createdByUserId, createdAt, updatedAt,
      shiftId?, shiftDate, dueTime?, priority ('normal'|'high'|'urgent'),
      status ('pending'|'completed'|'rescheduled'|'cancelled'),
      outcome? ('reached'|'voicemail'|'no-answer'|'rescheduled'|'wrong-number'),
      completedAt?, cancelledAt?, rescheduledToId?, rescheduledFromId?,
      linkedTaskId?, viewedByUpper? (bool — auto-acknowledged)
    } */
    escalations: [], // { id, itemId, fromUserId, toUserId, priority, reason, action, status, createdAt, resolvedAt, resolution }
    notesNotebooks: [], // { id, name, icon, color, createdById, createdAt, updatedAt, pages:[{id,title,content,createdAt,updatedAt}] }
    currentUserId: null,
    settings: {
      startHour: 6,
      endHour: 22,
      theme: 'dark',
      showAllProjectTasks: false,
      customStatuses: ['todo', 'in-progress', 'in-review', 'blocked', 'testing', 'done'],
      reminderDays: [1, 3, 7], // days before due date to remind
      sidebarCollapsed: {} // { sectionName: true/false }
    },

    load() {
      try {
        const users = localStorage.getItem('utcrm2_users');
        const items = localStorage.getItem('utcrm2_items');
        const projects = localStorage.getItem('utcrm2_projects');
        const comments = localStorage.getItem('utcrm2_comments');
        const activities = localStorage.getItem('utcrm2_activities');
        const notifications = localStorage.getItem('utcrm2_notifications');
        const templates = localStorage.getItem('utcrm2_templates');
        const savedFilters = localStorage.getItem('utcrm2_savedFilters');
        const savedTeamViews = localStorage.getItem('utcrm2_savedTeamViews');
        const shifts = localStorage.getItem('utcrm2_shifts');
        const shiftAssignments = localStorage.getItem('utcrm2_shiftAssignments');
        const shiftPatterns = localStorage.getItem('utcrm2_shiftPatterns');
        const callbacks = localStorage.getItem('utcrm2_callbacks');
        const escalations = localStorage.getItem('utcrm2_escalations');
        const notesNotebooks = localStorage.getItem('utcrm2_notesNotebooks');
        const settings = localStorage.getItem('utcrm2_settings');
        const currentUser = localStorage.getItem('utcrm2_currentUser');

        if (users) this.users = JSON.parse(users);
        else this.seedUsers();

        if (items) this.items = JSON.parse(items);
        else this.seedItems();

        if (projects) this.projects = JSON.parse(projects);
        else this.seedProjects();

        // Migration: backfill visibilityRole on pre-existing projects.
        // Personal projects default to 'everyone' (gate is bypassed by
        // creator/membership anyway). Team projects default to 'everyone'
        // to preserve legacy behaviour; upper mgmt can tighten per project.
        for (const p of this.projects) {
          if (!p.visibilityRole) p.visibilityRole = 'everyone';
        }

        // Migration: add employee availability status used for
        // live shift presence (available / break / lunch).
        for (const u of this.users) {
          if (!u.availabilityStatus) u.availabilityStatus = 'available';
        }

        if (comments) this.comments = JSON.parse(comments);
        else this.comments = [];

        if (activities) this.activities = JSON.parse(activities);
        else this.activities = [];

        if (notifications) this.notifications = JSON.parse(notifications);
        else this.notifications = [];

        if (templates) this.templates = JSON.parse(templates);
        else this.seedTemplates();

        if (savedFilters) this.savedFilters = JSON.parse(savedFilters);
        else this.savedFilters = [];

        if (savedTeamViews) this.savedTeamViews = JSON.parse(savedTeamViews);
        else this.savedTeamViews = [];

        if (shifts) this.shifts = JSON.parse(shifts);
        else this.seedShifts();

        if (shiftAssignments) this.shiftAssignments = JSON.parse(shiftAssignments);
        else this.shiftAssignments = [];

        if (shiftPatterns) this.shiftPatterns = JSON.parse(shiftPatterns);
        else this.shiftPatterns = [];

        if (callbacks) this.callbacks = JSON.parse(callbacks);
        else this.callbacks = [];

        if (escalations) this.escalations = JSON.parse(escalations);
        else this.escalations = [];

        if (notesNotebooks) this.notesNotebooks = JSON.parse(notesNotebooks);
        else this.seedNotesNotebooks();

        if (settings) this.settings = { ...this.settings, ...JSON.parse(settings) };
        if (currentUser) this.currentUserId = currentUser;
        else this.currentUserId = this.users[0]?.id;

        // Check for due date reminders
        this.checkReminders();
      } catch (e) {
        console.error('Load error:', e);
        this.seedUsers();
        this.seedItems();
        this.seedProjects();
        this.comments = [];
        this.activities = [];
        this.notifications = [];
        this.seedTemplates();
        this.savedFilters = [];
        this.seedShifts();
        this.shiftAssignments = [];
        this.shiftPatterns = [];
        this.callbacks = [];
        this.escalations = [];
        this.seedNotesNotebooks();
      }
    },

    save() {
      try {
        localStorage.setItem('utcrm2_users', JSON.stringify(this.users));
        localStorage.setItem('utcrm2_items', JSON.stringify(this.items));
        localStorage.setItem('utcrm2_projects', JSON.stringify(this.projects));
        localStorage.setItem('utcrm2_comments', JSON.stringify(this.comments));
        localStorage.setItem('utcrm2_activities', JSON.stringify(this.activities));
        localStorage.setItem('utcrm2_notifications', JSON.stringify(this.notifications));
        localStorage.setItem('utcrm2_templates', JSON.stringify(this.templates));
        localStorage.setItem('utcrm2_savedFilters', JSON.stringify(this.savedFilters));
        localStorage.setItem('utcrm2_savedTeamViews', JSON.stringify(this.savedTeamViews || []));
        localStorage.setItem('utcrm2_shifts', JSON.stringify(this.shifts));
        localStorage.setItem('utcrm2_shiftAssignments', JSON.stringify(this.shiftAssignments));
        localStorage.setItem('utcrm2_shiftPatterns', JSON.stringify(this.shiftPatterns || []));
        localStorage.setItem('utcrm2_callbacks', JSON.stringify(this.callbacks || []));
        localStorage.setItem('utcrm2_escalations', JSON.stringify(this.escalations));
        localStorage.setItem('utcrm2_notesNotebooks', JSON.stringify(this.notesNotebooks || []));
        localStorage.setItem('utcrm2_settings', JSON.stringify(this.settings));
        localStorage.setItem('utcrm2_currentUser', this.currentUserId);
      } catch (e) {
        console.error('Save error:', e);
      }
    },

    // Debounced persistence: collapses rapid successive writes into one flush.
    // Pass specific collection names to only stringify those; no args = full save.
    _saveTimer: null,
    _dirtyKeys: new Set(),
    _pendingAll: false,
    _storageKeyMap: {
      users: 'utcrm2_users', items: 'utcrm2_items', projects: 'utcrm2_projects',
      comments: 'utcrm2_comments', activities: 'utcrm2_activities',
      notifications: 'utcrm2_notifications', templates: 'utcrm2_templates',
      savedFilters: 'utcrm2_savedFilters', savedTeamViews: 'utcrm2_savedTeamViews', shifts: 'utcrm2_shifts',
      shiftAssignments: 'utcrm2_shiftAssignments', shiftPatterns: 'utcrm2_shiftPatterns', callbacks: 'utcrm2_callbacks', escalations: 'utcrm2_escalations', notesNotebooks: 'utcrm2_notesNotebooks',
      settings: 'utcrm2_settings'
    },

    saveDebounced(...keys) {
      if (keys.length === 0) this._pendingAll = true;
      else for (const k of keys) this._dirtyKeys.add(k);
      if (this._saveTimer) return;
      this._saveTimer = setTimeout(() => this.flush(), 250);
    },

    flush() {
      if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
      try {
        if (this._pendingAll) {
          this.save();
        } else if (this._dirtyKeys.size > 0) {
          for (const key of this._dirtyKeys) {
            const storageKey = this._storageKeyMap[key];
            if (storageKey) {
              localStorage.setItem(storageKey, JSON.stringify(this[key]));
            } else if (key === 'currentUser') {
              localStorage.setItem('utcrm2_currentUser', this.currentUserId);
            }
          }
        }
      } catch (e) {
        console.error('Save error:', e);
      }
      this._dirtyKeys.clear();
      this._pendingAll = false;
    },

    seedUsers() {
      this.users = [
        { id: 'u1', name: 'Sarah Anderson', email: 'sarah@company.com', role: 'upper', reportsTo: null, color: '#f59e0b' },
        { id: 'u2', name: 'Michael Chen', email: 'michael@company.com', role: 'manager', reportsTo: 'u1', color: '#8b5cf6' },
        { id: 'u3', name: 'Emily Rodriguez', email: 'emily@company.com', role: 'manager', reportsTo: 'u1', color: '#ec4899' },
        { id: 'u4', name: 'James Wilson', email: 'james@company.com', role: 'lead', reportsTo: 'u2', color: '#06b6d4' },
        { id: 'u5', name: 'Olivia Brown', email: 'olivia@company.com', role: 'lead', reportsTo: 'u3', color: '#10b981' },
        { id: 'u6', name: 'David Kim', email: 'david@company.com', role: 'employee', reportsTo: 'u4', color: '#6366f1' },
        { id: 'u7', name: 'Sophie Taylor', email: 'sophie@company.com', role: 'employee', reportsTo: 'u4', color: '#f43f5e' },
        { id: 'u8', name: 'Alex Martinez', email: 'alex@company.com', role: 'employee', reportsTo: 'u5', color: '#84cc16' }
      ];
      this.currentUserId = 'u1';
    },

    seedProjects() {
      this.projects = [
        { id: 'p1', name: 'Q1 Marketing', icon: '📢', color: '#ec4899', privacy: 'team', visibilityRole: 'everyone', createdById: 'u1', teamIds: ['u1', 'u2', 'u4', 'u6', 'u7'] },
        { id: 'p2', name: 'Product Launch', icon: '🚀', color: '#8b5cf6', privacy: 'team', visibilityRole: 'leads',    createdById: 'u1', teamIds: ['u1', 'u3', 'u5', 'u8'] },
        { id: 'p3', name: 'Infrastructure', icon: '🔧', color: '#06b6d4', privacy: 'team', visibilityRole: 'everyone', createdById: 'u2', teamIds: ['u2', 'u4', 'u6'] },
        { id: 'p4', name: 'My Personal Tasks', icon: '📝', color: '#22c55e', privacy: 'personal', visibilityRole: 'everyone', createdById: 'u6', teamIds: ['u6'] },
        { id: 'p5', name: 'Side Project', icon: '💡', color: '#f59e0b', privacy: 'personal', visibilityRole: 'everyone', createdById: 'u8', teamIds: ['u8'] }
      ];
    },

    seedItems() {
      const today = getToday();
      const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().split('T')[0];
      const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];
      const nextWeek = new Date(); nextWeek.setDate(nextWeek.getDate() + 5);
      const nextWeekStr = nextWeek.toISOString().split('T')[0];

      this.items = [
        { id: 1, text: 'Review Q1 strategy deck', type: 'task', priority: 'high', pid: 'p1', assigneeId: 'u2', createdById: 'u1', date: today, time: '10:00', done: false, status: 'in-progress', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 120, timeSpent: 45, attachments: [] },
        { id: 2, text: 'Team standup meeting', type: 'event', priority: 'medium', pid: 'p1', assigneeId: 'u4', createdById: 'u2', date: today, time: '09:00', done: false, status: 'todo', archived: false, recurrence: 'daily', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 30, timeSpent: 0, attachments: [] },
        { id: 3, text: 'Prepare launch presentation', type: 'task', priority: 'high', pid: 'p2', assigneeId: 'u5', createdById: 'u3', date: today, time: '14:00', done: false, status: 'in-progress', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 180, timeSpent: 60, attachments: [] },
        { id: 4, text: 'Update marketing assets', type: 'task', priority: 'medium', pid: 'p1', assigneeId: 'u6', createdById: 'u4', date: today, done: false, status: 'todo', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [1], timeEstimate: 90, timeSpent: 0, attachments: [] },
        { id: 5, text: 'Deploy infrastructure updates', type: 'task', priority: 'high', pid: 'p3', assigneeId: 'u6', createdById: 'u2', date: tomorrowStr, time: '11:00', done: false, status: 'blocked', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [8], timeEstimate: 60, timeSpent: 0, attachments: [] },
        { id: 6, text: 'Personal todo item', type: 'task', priority: 'low', pid: 'p4', assigneeId: 'u6', createdById: 'u6', date: tomorrowStr, done: false, status: 'todo', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 30, timeSpent: 0, attachments: [] },
        { id: 7, text: 'Sprint planning', type: 'event', priority: 'medium', pid: 'p2', assigneeId: 'u3', createdById: 'u1', date: nextWeekStr, time: '10:00', done: false, status: 'todo', archived: false, recurrence: 'weekly', recurDetails: { days: [1] }, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 60, timeSpent: 0, attachments: [] },
        { id: 8, text: 'Code review for feature X', type: 'task', priority: 'medium', pid: 'p3', assigneeId: 'u4', createdById: 'u2', date: today, done: false, status: 'in-review', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 45, timeSpent: 20, attachments: [] },
        { id: 9, text: 'Overdue task example', type: 'task', priority: 'high', pid: 'p1', assigneeId: 'u6', createdById: 'u2', date: yesterdayStr, done: false, status: 'todo', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 60, timeSpent: 0, attachments: [] },
        { id: 10, text: 'Backlog item - no date', type: 'task', priority: 'low', pid: 'p2', assigneeId: 'u8', createdById: 'u3', date: null, done: false, status: 'todo', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 0, timeSpent: 0, attachments: [] },
        { id: 11, text: 'My side project task', type: 'task', priority: 'medium', pid: 'p5', assigneeId: 'u8', createdById: 'u8', date: today, done: false, status: 'testing', archived: false, recurrence: 'none', recurDetails: null, createdAt: Date.now(), updatedAt: Date.now(), dependsOn: [], timeEstimate: 120, timeSpent: 100, attachments: [] }
      ];
    },

    seedTemplates() {
      this.templates = [
        { id: 't1', name: 'Daily Standup', type: 'event', priority: 'medium', recurrence: 'daily', recurDetails: null, time: '09:00', timeEstimate: 30 },
        { id: 't2', name: 'Weekly Sprint Planning', type: 'event', priority: 'high', recurrence: 'weekly', recurDetails: { days: [1] }, time: '10:00', timeEstimate: 60 },
        { id: 't3', name: 'Code Review', type: 'task', priority: 'medium', recurrence: 'none', recurDetails: null, timeEstimate: 45 },
        { id: 't4', name: 'Deploy to Production', type: 'task', priority: 'high', recurrence: 'none', recurDetails: null, timeEstimate: 60 }
      ];
    },

    seedShifts() {
      this.shifts = [
        { id: 'shift-morning', name: 'Morning', startHour: 6, endHour: 14, color: '#FFA500', description: '6 AM - 2 PM', createdAt: Date.now() },
        { id: 'shift-evening', name: 'Evening', startHour: 14, endHour: 22, color: '#4B0082', description: '2 PM - 10 PM', createdAt: Date.now() },
        { id: 'shift-graveyard', name: 'Graveyard', startHour: 22, endHour: 6, color: '#2F4F4F', description: '10 PM - 6 AM', createdAt: Date.now() },
        { id: 'shift-flexible', name: 'Flexible', startHour: 0, endHour: 24, color: '#20B2AA', description: 'Flexible hours', createdAt: Date.now() }
      ];
    },

    seedNotesNotebooks() {
      const now = Date.now();
      const currentUser = this.currentUserId || this.users[0]?.id || 'u1';
      this.notesNotebooks = [
        {
          id: 'nb-' + now,
          name: 'Team Notes',
          icon: '📓',
          color: '#6366f1',
          createdById: currentUser,
          createdAt: now,
          updatedAt: now,
          pages: [
            {
              id: 'np-' + now,
              title: 'Welcome',
              content: '<h2>Welcome</h2><p>Use this area for quick notes, docs, and team updates.</p><ul><li>Bullet lists</li><li>Colors</li><li>Headings</li></ul>',
              createdAt: now,
              updatedAt: now
            }
          ]
        }
      ];
    },

    checkReminders() {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const currentUser = this.getCurrentUser();
      if (!currentUser) return;

      this.items.forEach(item => {
        if (!item.date || item.done) return;
        const dueDate = new Date(item.date + 'T00:00:00');
        const diffDays = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));

        if (diffDays >= 0 && this.settings.reminderDays.includes(diffDays)) {
          // Check if notification already exists
          const exists = this.notifications.some(n => 
            n.itemId === item.id && n.type === 'reminder' && n.createdAt > Date.now() - 86400000
          );
          if (!exists && item.assigneeId === currentUser.id) {
            this.notifications.push({
              id: 'n' + Date.now(),
              userId: currentUser.id,
              type: 'reminder',
              message: `Task "${item.text}" is due in ${diffDays} day${diffDays === 1 ? '' : 's'}`,
              itemId: item.id,
              read: false,
              createdAt: Date.now()
            });
          }
        }
      });

      // Check for overdue tasks
      this.items.forEach(item => {
        if (!item.date || item.done) return;
        const dueDate = new Date(item.date + 'T00:00:00');
        if (dueDate < today) {
          const exists = this.notifications.some(n => 
            n.itemId === item.id && n.type === 'overdue' && n.createdAt > Date.now() - 86400000
          );
          if (!exists && item.assigneeId === currentUser.id) {
            this.notifications.push({
              id: 'n' + Date.now(),
              userId: currentUser.id,
              type: 'overdue',
              message: `Task "${item.text}" is overdue`,
              itemId: item.id,
              read: false,
              createdAt: Date.now()
            });
          }
        }
      });

      this.save();
    },

    reset() {
      if (confirm('⚠️ Delete ALL data? This cannot be undone!')) {
        localStorage.clear();
        location.reload();
      }
    },

    getCurrentUser() {
      return this.users.find(u => u.id === this.currentUserId) || this.users[0];
    },

    getUser(id) {
      return this.users.find(u => u.id === id);
    },

    getProject(id) {
      return this.projects.find(p => p.id === id);
    },

    getSubordinates(userId) {
      const user = this.getUser(userId);
      if (!user) return [];

      const directReports = this.users.filter(u => u.reportsTo === userId);
      let allSubs = [...directReports];

      directReports.forEach(dr => {
        allSubs = allSubs.concat(this.getSubordinates(dr.id));
      });

      return allSubs;
    },

    getDelegableUsers(userId) {
      const user = this.getUser(userId);
      if (!user) return [];

      return this.users.filter(u => {
        if (u.id === userId) return true;
        return canDelegate(user.role, u.role);
      });
    },

    // Role-level required by a project's `visibilityRole` field:
    //   'everyone' → 1 (any role), 'leads' → 2, 'upper' → 4. Unset
    //   values fall back to 'everyone' so pre-existing projects keep
    //   working without a manual migration step.
    _projectVisibilityLevel(project) {
      const role = project?.visibilityRole || 'everyone';
      if (role === 'upper') return 4;
      if (role === 'leads') return 2;
      return 1;
    },

    // Can `userId` see `project`?
    //
    // Rules (in order):
    //   1. Upper management always passes.
    //   2. Personal projects: visible only to creator + explicit
    //      teamIds members, regardless of visibilityRole.
    //   3. Team projects: user's role level must meet the project's
    //      visibilityRole gate (everyone=1 / leads=2 / upper=4). The
    //      creator of the project always retains access so they can't
    //      lock themselves out by raising the gate.
    canAccessProject(userId, project) {
      if (!project) return false;
      const user = this.getUser(userId);
      if (!user) return false;
      const level = getRoleLevel(user.role);
      if (level >= 4) return true; // upper always passes
      if (project.createdById === userId) return true; // creator escape
      if (project.privacy === 'personal') {
        return (project.teamIds || []).includes(userId);
      }
      const gate = this._projectVisibilityLevel(project);
      return level >= gate;
    },

    getVisibleProjects(userId) {
      const user = this.getUser(userId);
      if (!user) return [];
      return this.projects.filter(p => this.canAccessProject(userId, p));
    },

    getVisibleTasksForProject(userId, projectId) {
      const user = this.getUser(userId);
      const project = this.getProject(projectId);
      if (!user || !project) return [];

      let tasks = this.items.filter(i => i.pid === projectId);

      // If user is employee and setting is off, only show their tasks
      if (getRoleLevel(user.role) <= 1 && !this.settings.showAllProjectTasks) {
        tasks = tasks.filter(i => i.assigneeId === userId || i.createdById === userId);
      }

      return tasks;
    },

    // Comments & Activity
    addComment(itemId, userId, text) {
      const comment = {
        id: 'c' + Date.now(),
        itemId: parseInt(itemId, 10),
        userId,
        text: text.trim(),
        createdAt: Date.now()
      };
      this.comments.push(comment);
      this.addActivity(itemId, userId, 'commented', `Added a comment`);
      this.save();
      return comment;
    },

    getComments(itemId) {
      return this.comments.filter(c => c.itemId === parseInt(itemId, 10)).sort((a, b) => a.createdAt - b.createdAt);
    },

    addActivity(itemId, userId, action, details) {
      const activity = {
        id: 'a' + Date.now(),
        itemId: parseInt(itemId, 10),
        userId,
        action,
        details,
        createdAt: Date.now()
      };
      this.activities.push(activity);
      this.save();
      return activity;
    },

    getActivities(itemId) {
      return this.activities.filter(a => a.itemId === parseInt(itemId, 10)).sort((a, b) => b.createdAt - a.createdAt);
    },

    // Notifications
    getUnreadNotifications(userId) {
      return this.notifications.filter(n => n.userId === userId && !n.read);
    },

    markNotificationRead(notificationId) {
      const notif = this.notifications.find(n => n.id === notificationId);
      if (notif) {
        notif.read = true;
        this.save();
      }
    },

    markAllNotificationsRead(userId) {
      this.notifications.forEach(n => {
        if (n.userId === userId && !n.read) n.read = true;
      });
      this.save();
    },

    // Task Dependencies
    canStartTask(itemId) {
      const item = this.items.find(i => i.id === parseInt(itemId, 10));
      if (!item || !item.dependsOn || item.dependsOn.length === 0) return true;
      return item.dependsOn.every(depId => {
        const dep = this.items.find(i => i.id === depId);
        return dep && dep.done;
      });
    },

    getBlockedTasks(itemId) {
      return this.items.filter(i => i.dependsOn && i.dependsOn.includes(parseInt(itemId, 10)));
    },

    // Time Tracking
    getTotalTimeEstimate(userId) {
      return this.items
        .filter(i => i.assigneeId === userId && !i.done && !i.archived)
        .reduce((sum, i) => sum + (i.timeEstimate || 0), 0);
    },

    getTotalTimeSpent(userId) {
      return this.items
        .filter(i => i.assigneeId === userId)
        .reduce((sum, i) => sum + (i.timeSpent || 0), 0);
    },

    // Templates
    createTaskFromTemplate(templateId, projectId, assigneeId, date) {
      const template = this.templates.find(t => t.id === templateId);
      if (!template) return null;

      const currentUser = this.getCurrentUser();
      const newItem = {
        id: Date.now(),
        text: template.name,
        type: template.type,
        priority: template.priority,
        pid: projectId || null,
        assigneeId: assigneeId || currentUser.id,
        createdById: currentUser.id,
        date: date || null,
        time: template.time || null,
        done: false,
        status: 'todo',
        archived: false,
        recurrence: template.recurrence || 'none',
        recurDetails: template.recurDetails || null,
        createdAt: Date.now(),
        dependsOn: [],
        timeEstimate: template.timeEstimate || 0,
        timeSpent: 0,
        attachments: []
      };

      this.items.push(newItem);
      this.addActivity(newItem.id, currentUser.id, 'created', `Created from template "${template.name}"`);
      this.save();
      return newItem;
    },

    // Filters
    saveFilter(name, criteria) {
      const filter = {
        id: 'f' + Date.now(),
        name,
        criteria,
        createdAt: Date.now(),
        createdBy: this.currentUserId
      };
      this.savedFilters.push(filter);
      this.save();
      return filter;
    },

    getSavedFilters(userId) {
      return this.savedFilters.filter(f => f.createdBy === userId).sort((a, b) => b.createdAt - a.createdAt);
    },

    deleteFilter(filterId) {
      this.savedFilters = this.savedFilters.filter(f => f.id !== filterId);
      this.save();
    },

    // Advanced Search
    advancedSearch(criteria) {
      const currentUser = this.getCurrentUser();
      let results = this.items.filter(i => !i.archived);

      if (criteria.priority) {
        results = results.filter(i => i.priority === criteria.priority);
      }

      if (criteria.status) {
        results = results.filter(i => (i.status || 'todo') === criteria.status);
      }

      if (criteria.assigneeId) {
        results = results.filter(i => i.assigneeId === criteria.assigneeId);
      }

      if (criteria.creatorId) {
        results = results.filter(i => i.createdById === criteria.creatorId);
      }

      if (criteria.projectId) {
        results = results.filter(i => i.pid === criteria.projectId);
      }

      if (criteria.dateFrom) {
        results = results.filter(i => i.date && i.date >= criteria.dateFrom);
      }

      if (criteria.dateTo) {
        results = results.filter(i => i.date && i.date <= criteria.dateTo);
      }

      if (criteria.done !== undefined) {
        results = results.filter(i => i.done === criteria.done);
      }

      if (criteria.text) {
        const q = criteria.text.toLowerCase();
        results = results.filter(i => (i.text || '').toLowerCase().includes(q));
      }

      // Filter by visibility
      const visibleProjects = this.getVisibleProjects(currentUser.id);
      const visibleProjectIds = visibleProjects.map(p => p.id);

      results = results.filter(i => {
        if (!i.pid) return i.assigneeId === currentUser.id || i.createdById === currentUser.id;
        if (!visibleProjectIds.includes(i.pid)) return false;
        const project = this.getProject(i.pid);
        if (project.privacy === 'personal') {
          return i.assigneeId === currentUser.id || i.createdById === currentUser.id;
        }
        if (getRoleLevel(currentUser.role) >= 2 || this.settings.showAllProjectTasks) {
          return true;
        }
        return i.assigneeId === currentUser.id || i.createdById === currentUser.id;
      });

      return results;
    },

    // Team Tasks - for managers/leads
    getTeamTasks(userId) {
      const user = this.getUser(userId);
      if (!user) return [];

      const subordinates = this.getSubordinates(userId);
      const teamMemberIds = [userId, ...subordinates.map(s => s.id)];

      return this.items.filter(i => 
        !i.archived && teamMemberIds.includes(i.assigneeId)
      ).sort((a, b) => {
        // Sort: today first, then by due date, then by priority
        const today = getToday();
        const aIsToday = a.date === today ? 0 : 1;
        const bIsToday = b.date === today ? 0 : 1;
        if (aIsToday !== bIsToday) return aIsToday - bIsToday;

        if (a.date && b.date) return a.date.localeCompare(b.date);
        if (a.date) return -1;
        if (b.date) return 1;

        const priorityOrder = { high: 0, medium: 1, low: 2 };
        return (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2);
      });
    },

    // Delegation functions
    getDelegatedByMe(userId) {
      return this.items.filter(i => 
        i.createdById === userId && 
        i.assigneeId !== userId && 
        !i.archived
      );
    },

    getDelegatedToMe(userId) {
      return this.items.filter(i => 
        i.assigneeId === userId && 
        i.createdById !== userId && 
        !i.archived
      );
    },

    getDelegationMetrics(userId) {
      const delegated = this.getDelegatedByMe(userId);
      const today = getToday();
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const weekAgoStr = weekAgo.toISOString().split('T')[0];

      const thisWeek = delegated.filter(i => {
        const created = new Date(i.createdAt);
        return created >= weekAgo;
      });

      const completed = thisWeek.filter(i => i.done);
      const inProgress = thisWeek.filter(i => !i.done && (i.status === 'in-progress' || i.status === 'in-review' || i.status === 'testing'));
      const overdue = thisWeek.filter(i => !i.done && i.date && i.date < today);
      const notStarted = thisWeek.filter(i => !i.done && (i.status === 'todo' || !i.status));

      const completionRate = thisWeek.length > 0 ? Math.round((completed.length / thisWeek.length) * 100) : 0;

      // Calculate average time to close
      const completedTimes = completed
        .filter(i => i.createdAt && i.updatedAt)
        .map(i => {
          const created = new Date(i.createdAt);
          const updated = new Date(i.updatedAt || i.createdAt);
          return (updated - created) / (1000 * 60 * 60 * 24); // days
        });

      const avgTime = completedTimes.length > 0
        ? (completedTimes.reduce((a, b) => a + b, 0) / completedTimes.length).toFixed(1)
        : '0';

      return {
        total: thisWeek.length,
        completed: completed.length,
        inProgress: inProgress.length,
        overdue: overdue.length,
        notStarted: notStarted.length,
        completionRate,
        avgTime
      };
    },

    getDelegationHistory(itemId) {
      const activities = this.getActivities(itemId);
      const item = this.items.find(i => i.id === parseInt(itemId, 10));
      if (!item) return [];

      const history = [];

      // Initial delegation
      const creator = this.getUser(item.createdById);
      const assignee = this.getUser(item.assigneeId);
      if (creator && assignee && creator.id !== assignee.id) {
        history.push({
          type: 'delegated',
          userId: creator.id,
          message: `Delegated by ${creator.name} to ${assignee.name}`,
          timestamp: item.createdAt
        });
      }

      // Track status changes
      const statusChanges = activities.filter(a => a.action === 'status_changed' || a.action === 'completed' || a.action === 'reopened');
      statusChanges.forEach(a => {
        history.push({
          type: a.action,
          userId: a.userId,
          message: a.details || a.action,
          timestamp: a.createdAt
        });
      });

      // Track reassignments
      const reassignments = activities.filter(a => a.action === 'reassigned');
      reassignments.forEach(a => {
        history.push({
          type: 'reassigned',
          userId: a.userId,
          message: a.details || 'Task reassigned',
          timestamp: a.createdAt
        });
      });

      // Track comments
      const comments = this.getComments(itemId);
      comments.forEach(c => {
        history.push({
          type: 'commented',
          userId: c.userId,
          message: `Added comment: "${c.text.substring(0, 50)}${c.text.length > 50 ? '...' : ''}"`,
          timestamp: c.createdAt
        });
      });

      // Sort by timestamp
      return history.sort((a, b) => a.timestamp - b.timestamp);
    },

    // Shift Management functions
    getShift(shiftId) {
      return this.shifts.find(s => s.id === shiftId);
    },

    getUserShift(userId, date = null) {
      const targetDate = date || getToday();
      // Explicit assignment wins over recurring pattern.
      const assignment = this.shiftAssignments.find(sa =>
        sa.userId === userId &&
        sa.startDate <= targetDate &&
        (!sa.endDate || sa.endDate >= targetDate)
      );
      if (assignment) return this.getShift(assignment.shiftId);
      // Fallback: first matching recurring pattern for this weekday.
      const d = new Date(targetDate + 'T00:00:00');
      const dow = d.getDay(); // 0=Sun .. 6=Sat
      const pattern = (this.shiftPatterns || []).find(p =>
        p.userId === userId &&
        p.startDate <= targetDate &&
        (!p.endDate || p.endDate >= targetDate) &&
        Array.isArray(p.daysOfWeek) && p.daysOfWeek.includes(dow)
      );
      if (pattern) {
        const sh = this.getShift(pattern.shiftId);
        if (sh) return { ...sh, _fromPattern: true, _patternId: pattern.id };
      }
      return null;
    },

    // Returns whether "now" is inside this shift's active window.
    // Handles overnight shifts where endHour < startHour.
    isNowWithinShift(shift, now = new Date()) {
      if (!shift) return false;
      if (shift.startHour === 0 && shift.endHour === 24) return true;
      const mins = now.getHours() * 60 + now.getMinutes();
      const start = (shift.startHour || 0) * 60;
      const end = (shift.endHour || 0) * 60;
      if (end > start) return mins >= start && mins < end;
      return mins >= start || mins < end;
    },

    getAvailabilityStatus(userId) {
      const u = this.getUser(userId);
      return u?.availabilityStatus || 'available';
    },

    setAvailabilityStatus(userId, status) {
      const allowed = new Set(['available', 'break', 'lunch']);
      const next = allowed.has(status) ? status : 'available';
      const u = this.getUser(userId);
      if (!u) return false;
      u.availabilityStatus = next;
      u.availabilityUpdatedAt = Date.now();
      this.saveDebounced('users');
      return true;
    },

    getLiveShiftAvailabilitySummary(date = null, now = new Date()) {
      const targetDate = date || getToday();
      const summary = {
        onShift: 0,
        available: 0,
        breakCount: 0,
        lunchCount: 0
      };

      for (const u of this.users) {
        const shift = this.getUserShift(u.id, targetDate);
        if (!shift || !this.isNowWithinShift(shift, now)) continue;
        summary.onShift++;
        const st = this.getAvailabilityStatus(u.id);
        if (st === 'break') summary.breakCount++;
        else if (st === 'lunch') summary.lunchCount++;
        else summary.available++;
      }
      return summary;
    },

    // Pattern CRUD helpers (used by Shift Workspace recurring UI).
    addShiftPattern(userId, shiftId, daysOfWeek, startDate, endDate = null) {
      const pattern = {
        id: 'sp' + Date.now() + Math.random().toString(16).slice(2, 6),
        userId, shiftId,
        daysOfWeek: (daysOfWeek || []).slice().sort(),
        startDate, endDate,
        createdAt: Date.now()
      };
      this.shiftPatterns.push(pattern);
      this.saveDebounced('shiftPatterns');
      return pattern;
    },

    removeShiftPattern(patternId) {
      this.shiftPatterns = (this.shiftPatterns || []).filter(p => p.id !== patternId);
      this.saveDebounced('shiftPatterns');
    },

    getShiftPatternsForUser(userId) {
      return (this.shiftPatterns || []).filter(p => p.userId === userId);
    },

    // ============================================================
    //                   CALLBACK MANAGEMENT
    // ------------------------------------------------------------
    // Callbacks are lightweight "needs-to-be-called-back" records
    // that an employee tracks during a shift. Once the shift ends,
    // any still-pending callback flips to 'overdue' (computed) and
    // surfaces as an urgent alert on upper management views.
    // ============================================================

    createCallback(data) {
      const currentUser = this.getCurrentUser();
      const cb = {
        id: 'cb' + Date.now() + Math.random().toString(16).slice(2, 6),
        contactName: (data.contactName || '').trim(),
        contactPhone: (data.contactPhone || '').trim(),
        contactEmail: (data.contactEmail || '').trim(),
        reason: (data.reason || '').trim(),
        notes: (data.notes || '').trim(),
        assigneeId: data.assigneeId || currentUser.id,
        createdByUserId: currentUser.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        shiftId: data.shiftId || null,
        shiftDate: data.shiftDate || getToday(),
        dueTime: data.dueTime || null,
        priority: data.priority || 'normal',
        status: 'pending',
        outcome: null,
        completedAt: null,
        cancelledAt: null,
        rescheduledToId: null,
        rescheduledFromId: data.rescheduledFromId || null,
        linkedTaskId: null,
        viewedByUpper: false
      };
      // Auto-resolve shiftId from the assignee's shift on shiftDate if not set.
      if (!cb.shiftId && cb.shiftDate) {
        const sh = this.getUserShift(cb.assigneeId, cb.shiftDate);
        if (sh) cb.shiftId = sh.id;
      }
      this.callbacks.push(cb);
      this.saveDebounced('callbacks');
      return cb;
    },

    updateCallback(id, updates) {
      const cb = this.callbacks.find(c => c.id === id);
      if (!cb) return null;
      Object.assign(cb, updates, { updatedAt: Date.now() });
      this.saveDebounced('callbacks');
      return cb;
    },

    completeCallback(id, outcome, notes) {
      const cb = this.callbacks.find(c => c.id === id);
      if (!cb) return null;
      cb.status = 'completed';
      cb.outcome = outcome || 'reached';
      if (notes) cb.notes = (cb.notes ? cb.notes + '\n' : '') + notes;
      cb.completedAt = Date.now();
      cb.updatedAt = Date.now();
      this.saveDebounced('callbacks');
      return cb;
    },

    cancelCallback(id, reason) {
      const cb = this.callbacks.find(c => c.id === id);
      if (!cb) return null;
      cb.status = 'cancelled';
      cb.cancelledAt = Date.now();
      cb.updatedAt = Date.now();
      if (reason) cb.notes = (cb.notes ? cb.notes + '\n' : '') + 'Cancelled: ' + reason;
      this.saveDebounced('callbacks');
      return cb;
    },

    // Reschedule a callback to a future shift date. Marks the source
    // as 'rescheduled' (no longer overdue) and creates a fresh pending
    // callback on the target date, linked both ways.
    rescheduleCallback(id, toShiftDate, newAssigneeId) {
      const cb = this.callbacks.find(c => c.id === id);
      if (!cb) return null;
      const newCb = this.createCallback({
        contactName: cb.contactName,
        contactPhone: cb.contactPhone,
        contactEmail: cb.contactEmail,
        reason: cb.reason,
        notes: cb.notes,
        assigneeId: newAssigneeId || cb.assigneeId,
        shiftDate: toShiftDate,
        dueTime: cb.dueTime,
        priority: cb.priority === 'normal' ? 'high' : cb.priority, // carry urgency forward
        rescheduledFromId: cb.id
      });
      cb.status = 'rescheduled';
      cb.rescheduledToId = newCb.id;
      cb.updatedAt = Date.now();
      this.saveDebounced('callbacks');
      return newCb;
    },

    reassignCallback(id, newAssigneeId) {
      const cb = this.callbacks.find(c => c.id === id);
      if (!cb || cb.assigneeId === newAssigneeId) return null;
      cb.assigneeId = newAssigneeId;
      // Re-resolve shift for the new assignee on the same date.
      const sh = this.getUserShift(newAssigneeId, cb.shiftDate);
      cb.shiftId = sh ? sh.id : null;
      cb.updatedAt = Date.now();
      this.saveDebounced('callbacks');
      return cb;
    },

    deleteCallback(id) {
      this.callbacks = this.callbacks.filter(c => c.id !== id);
      this.saveDebounced('callbacks');
    },

    // Hierarchical visibility: an employee sees only own callbacks;
    // a lead/manager sees own + everyone reporting up to them
    // (recursive); upper management sees everyone.
    getVisibleCallbacks(userId) {
      const user = this.getUser(userId);
      if (!user) return [];
      if (getRoleLevel(user.role) >= 4) return this.callbacks.slice(); // upper
      if (getRoleLevel(user.role) >= 2) {
        // lead / manager
        const subs = this.getSubordinates(userId).map(u => u.id);
        const allowed = new Set([userId, ...subs]);
        return this.callbacks.filter(c => allowed.has(c.assigneeId));
      }
      return this.callbacks.filter(c => c.assigneeId === userId);
    },

    // Helper: return the end Unix ms of a shift on a given date.
    // Handles overnight shifts (endHour < startHour) by pushing the
    // end time to the following calendar day.
    getShiftEndMs(shiftId, shiftDate) {
      const sh = this.getShift(shiftId);
      if (!sh || !shiftDate) return null;
      const start = new Date(shiftDate + 'T00:00:00');
      start.setHours(sh.startHour || 0, 0, 0, 0);
      const end = new Date(start);
      if ((sh.endHour || 0) <= (sh.startHour || 0)) {
        // overnight: add 24h minus the difference
        end.setDate(end.getDate() + 1);
      }
      end.setHours(sh.endHour || 0, 0, 0, 0);
      return end.getTime();
    },

    // Returns true if a callback is past its shift-end and still pending.
    isCallbackOverdue(cb, nowMs) {
      if (!cb || cb.status !== 'pending') return false;
      const now = nowMs != null ? nowMs : Date.now();
      // Prefer shift-based: end of the assigned shift.
      if (cb.shiftId && cb.shiftDate) {
        const endMs = this.getShiftEndMs(cb.shiftId, cb.shiftDate);
        if (endMs != null) return now > endMs;
      }
      // Fallback: callback due at midnight of its shiftDate+1.
      if (cb.shiftDate) {
        const midnight = new Date(cb.shiftDate + 'T00:00:00');
        midnight.setDate(midnight.getDate() + 1);
        return now > midnight.getTime();
      }
      return false;
    },

    // Categorise callbacks into buckets (used by the view + sidebar badges).
    bucketCallbacks(list, nowMs) {
      const now = nowMs != null ? nowMs : Date.now();
      const todayIso = getToday();
      const buckets = {
        overdue: [],     // pending AND past shift-end
        currentShift: [], // pending AND shiftDate === today AND not overdue
        upcoming: [],    // pending AND shiftDate > today
        completedToday: [],
        cancelled: [],
        other: []
      };
      for (const cb of list) {
        if (cb.status === 'cancelled') { buckets.cancelled.push(cb); continue; }
        if (cb.status === 'rescheduled') { buckets.other.push(cb); continue; }
        if (cb.status === 'completed') {
          const compDate = cb.completedAt ? new Date(cb.completedAt).toISOString().split('T')[0] : null;
          if (compDate === todayIso) buckets.completedToday.push(cb);
          else buckets.other.push(cb);
          continue;
        }
        // pending
        if (this.isCallbackOverdue(cb, now)) { buckets.overdue.push(cb); continue; }
        if (cb.shiftDate && cb.shiftDate > todayIso) { buckets.upcoming.push(cb); continue; }
        buckets.currentShift.push(cb);
      }
      return buckets;
    },

    getShiftTeam(shiftId, date = null) {
      const targetDate = date || getToday();
      return this.shiftAssignments
        .filter(sa => 
          sa.shiftId === shiftId && 
          sa.startDate <= targetDate && 
          (!sa.endDate || sa.endDate >= targetDate)
        )
        .map(sa => this.getUser(sa.userId))
        .filter(Boolean);
    },

    assignShift(userId, shiftId, startDate, endDate = null) {
      // End any existing assignments that overlap
      const existing = this.shiftAssignments.find(sa => 
        sa.userId === userId && 
        sa.startDate <= startDate && 
        (!sa.endDate || sa.endDate >= startDate)
      );
      
      if (existing) {
        // End the existing assignment before the new one starts
        if (existing.startDate < startDate) {
          existing.endDate = new Date(new Date(startDate).getTime() - 86400000).toISOString().split('T')[0];
        } else {
          // Remove if it starts on or after the new assignment
          this.shiftAssignments = this.shiftAssignments.filter(sa => sa.id !== existing.id);
        }
      }

      const assignment = {
        id: 'sa' + Date.now(),
        userId,
        shiftId,
        startDate,
        endDate,
        createdAt: Date.now()
      };
      this.shiftAssignments.push(assignment);
      this.save();
      return assignment;
    },

    removeShiftAssignment(assignmentId) {
      this.shiftAssignments = this.shiftAssignments.filter(sa => sa.id !== assignmentId);
      this.save();
    },

    getUpcomingShiftChanges(userId, days = 7) {
      const today = getToday();
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + days);
      const futureDateStr = futureDate.toISOString().split('T')[0];
      
      return this.shiftAssignments.filter(sa => 
        sa.userId === userId && 
        sa.startDate > today && 
        sa.startDate <= futureDateStr
      ).sort((a, b) => a.startDate.localeCompare(b.startDate));
    },

    createShift(name, startHour, endHour, color, description) {
      const shift = {
        id: 'shift-' + Date.now(),
        name,
        startHour,
        endHour,
        color,
        description,
        createdAt: Date.now()
      };
      this.shifts.push(shift);
      this.save();
      return shift;
    },

    updateShift(shiftId, updates) {
      const shift = this.shifts.find(s => s.id === shiftId);
      if (shift) {
        Object.assign(shift, updates);
        this.save();
      }
      return shift;
    },

    deleteShift(shiftId) {
      // Remove all assignments for this shift
      this.shiftAssignments = this.shiftAssignments.filter(sa => sa.shiftId !== shiftId);
      // Remove the shift
      this.shifts = this.shifts.filter(s => s.id !== shiftId);
      this.save();
    },

    // ========== ESCALATION FUNCTIONS ==========
    createEscalation(itemId, toUserId, priority, reason, action) {
      const currentUser = this.getCurrentUser();
      const escalation = {
        id: 'esc' + Date.now(),
        itemId: parseInt(itemId, 10),
        fromUserId: currentUser.id,
        toUserId,
        priority, // 'normal', 'high', 'urgent'
        reason,
        action, // 'approve', 'review', 'decision', 'signoff'
        status: 'pending', // 'pending', 'approved', 'rejected', 'in-review'
        createdAt: Date.now(),
        resolvedAt: null,
        resolution: null
      };
      this.escalations.push(escalation);
      
      // Add activity
      this.addActivity(itemId, currentUser.id, 'escalated', `Escalated to ${this.getUser(toUserId)?.name || 'reviewer'} for ${action}`);
      
      // Add notification to reviewer
      this.notifications.push({
        id: 'n' + Date.now(),
        userId: toUserId,
        type: 'escalation',
        message: `${currentUser.name} sent you a task for ${action}`,
        itemId: parseInt(itemId, 10),
        escalationId: escalation.id,
        read: false,
        createdAt: Date.now()
      });
      
      this.save();
      return escalation;
    },

    resolveEscalation(escalationId, status, resolution) {
      const escalation = this.escalations.find(e => e.id === escalationId);
      if (!escalation) return null;

      const currentUser = this.getCurrentUser();
      escalation.status = status; // 'approved', 'rejected'
      escalation.resolvedAt = Date.now();
      escalation.resolution = resolution;

      // Add activity
      this.addActivity(escalation.itemId, currentUser.id, status, `${status === 'approved' ? 'Approved' : 'Rejected'}: ${resolution || 'No comment'}`);

      // Notify the sender
      this.notifications.push({
        id: 'n' + Date.now(),
        userId: escalation.fromUserId,
        type: 'escalation_resolved',
        message: `Your escalation was ${status}: ${resolution || 'No comment'}`,
        itemId: escalation.itemId,
        escalationId: escalation.id,
        read: false,
        createdAt: Date.now()
      });

      this.save();
      return escalation;
    },

    getPendingEscalations(userId) {
      return this.escalations.filter(e => 
        e.toUserId === userId && e.status === 'pending'
      ).sort((a, b) => {
        // Sort by priority, then by date
        const priorityOrder = { urgent: 0, high: 1, normal: 2 };
        const aPriority = priorityOrder[a.priority] || 2;
        const bPriority = priorityOrder[b.priority] || 2;
        if (aPriority !== bPriority) return aPriority - bPriority;
        return b.createdAt - a.createdAt;
      });
    },

    getSentEscalations(userId) {
      return this.escalations.filter(e => 
        e.fromUserId === userId
      ).sort((a, b) => b.createdAt - a.createdAt);
    },

    getEscalationStats(userId) {
      const pending = this.getPendingEscalations(userId);
      const sent = this.getSentEscalations(userId);
      const today = getToday();
      const todayStart = new Date(today).getTime();

      return {
        urgent: pending.filter(e => e.priority === 'urgent').length,
        pending: pending.length,
        approvedToday: this.escalations.filter(e => 
          e.toUserId === userId && 
          e.status === 'approved' && 
          e.resolvedAt >= todayStart
        ).length,
        avgResponseTime: this.calculateAvgResponseTime(userId)
      };
    },

    calculateAvgResponseTime(userId) {
      const resolved = this.escalations.filter(e => 
        e.toUserId === userId && 
        e.resolvedAt
      );
      if (resolved.length === 0) return '-';
      
      const totalHours = resolved.reduce((sum, e) => {
        return sum + ((e.resolvedAt - e.createdAt) / (1000 * 60 * 60));
      }, 0);
      
      const avgHours = totalHours / resolved.length;
      if (avgHours < 1) return `${Math.round(avgHours * 60)}m`;
      if (avgHours < 24) return `${Math.round(avgHours)}h`;
      return `${Math.round(avgHours / 24)}d`;
    },

    // Priority Queue functions
    getPriorityQueueTasks(userId) {
      const user = this.getUser(userId);
      const today = getToday();
      const weekEnd = getWeekEnd();
      const subordinates = this.getSubordinates(userId);
      const teamMemberIds = [userId, ...subordinates.map(s => s.id)];

      // Get tasks for this user and their team
      const tasks = this.items.filter(i => 
        !i.archived && !i.done && teamMemberIds.includes(i.assigneeId)
      );

      // Categorize tasks
      const critical = tasks.filter(i => 
        i.priority === 'high' && i.date && i.date < today
      );

      const urgent = tasks.filter(i => 
        (i.date === today || (i.date && i.date < today)) && !critical.includes(i)
      );

      const review = tasks.filter(i => 
        i.status === 'in-review' && !critical.includes(i) && !urgent.includes(i)
      );

      // Also include escalations pending for this user
      const pendingEscalations = this.getPendingEscalations(userId);
      pendingEscalations.forEach(e => {
        const item = this.items.find(i => i.id === e.itemId);
        if (item && !review.some(r => r.id === item.id)) {
          review.push({ ...item, _escalation: e });
        }
      });

      const highPriority = tasks.filter(i => 
        i.priority === 'high' && 
        i.date && i.date >= today && i.date <= weekEnd &&
        !critical.includes(i) && !urgent.includes(i) && !review.includes(i)
      );

      return { critical, urgent, review, highPriority };
    },

    // =======================
    // Notes / Notebook helpers
    // =======================
    getNotebook(notebookId) {
      return (this.notesNotebooks || []).find(nb => nb.id === notebookId) || null;
    },

    getPage(notebookId, pageId) {
      const nb = this.getNotebook(notebookId);
      if (!nb) return null;
      return (nb.pages || []).find(p => p.id === pageId) || null;
    },

    createNotebook(name, createdById) {
      const now = Date.now();
      const notebook = {
        id: 'nb-' + now + Math.random().toString(16).slice(2, 6),
        name: (name || 'Untitled Notebook').trim(),
        icon: '📘',
        color: '#6366f1',
        createdById,
        createdAt: now,
        updatedAt: now,
        pages: []
      };
      const firstPage = {
        id: 'np-' + now + Math.random().toString(16).slice(2, 6),
        title: 'New Page',
        content: '<p>Start writing...</p>',
        createdAt: now,
        updatedAt: now
      };
      notebook.pages.push(firstPage);
      this.notesNotebooks.push(notebook);
      this.saveDebounced('notesNotebooks');
      return { notebook, firstPage };
    },

    createNotebookPage(notebookId, title = 'Untitled') {
      const nb = this.getNotebook(notebookId);
      if (!nb) return null;
      const now = Date.now();
      const page = {
        id: 'np-' + now + Math.random().toString(16).slice(2, 6),
        title: (title || 'Untitled').trim(),
        content: '<p></p>',
        createdAt: now,
        updatedAt: now
      };
      nb.pages = nb.pages || [];
      nb.pages.push(page);
      nb.updatedAt = now;
      this.saveDebounced('notesNotebooks');
      return page;
    },

    renameNotebook(notebookId, name) {
      const nb = this.getNotebook(notebookId);
      if (!nb) return false;
      nb.name = (name || '').trim() || nb.name;
      nb.updatedAt = Date.now();
      this.saveDebounced('notesNotebooks');
      return true;
    },

    renameNotebookPage(notebookId, pageId, title) {
      const page = this.getPage(notebookId, pageId);
      if (!page) return false;
      page.title = (title || '').trim() || page.title;
      page.updatedAt = Date.now();
      const nb = this.getNotebook(notebookId);
      if (nb) nb.updatedAt = page.updatedAt;
      this.saveDebounced('notesNotebooks');
      return true;
    },

    updateNotebookPageContent(notebookId, pageId, content) {
      const page = this.getPage(notebookId, pageId);
      if (!page) return false;
      page.content = content || '<p></p>';
      page.updatedAt = Date.now();
      const nb = this.getNotebook(notebookId);
      if (nb) nb.updatedAt = page.updatedAt;
      this.saveDebounced('notesNotebooks');
      return true;
    },

    deleteNotebookPage(notebookId, pageId) {
      const nb = this.getNotebook(notebookId);
      if (!nb || !Array.isArray(nb.pages)) return false;
      if (nb.pages.length <= 1) return false;
      nb.pages = nb.pages.filter(p => p.id !== pageId);
      nb.updatedAt = Date.now();
      this.saveDebounced('notesNotebooks');
      return true;
    }
  };

  // ========== APP STATE ==========
  const State = {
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
    selectedTasks: [], // For bulk actions
    viewingTaskDetails: null, // Task ID for detail panel
    notificationPanelOpen: false,
    advancedSearchCriteria: {}, // For advanced search
    sidebarExpanded: { // Track which sidebar sections are expanded
      workspace: true,
      team: true,
      projects: true
    },
    escalationFilter: 'pending', // 'pending', 'sent', 'approved', 'rejected'
    quickActionsTarget: null, // Task ID for quick actions menu
    quickActionsPosition: { x: 0, y: 0 },
    notesNotebookId: null,
    notesPageId: null,
    _notesSaveTimer: null,
    delegationSubFilter: 'all', // 'all', 'in-progress', 'overdue' for delegated by me
    delegationSortBy: 'recent', // 'recent', 'people', 'due-date', 'priority'
    teamShiftFilter: '', // Filter team view by shift
    teamRoleFilter: '', // Filter team view by role (upper/manager/lead/employee)
    teamOnlyReports: false, // Show only direct reports of current user
    teamHideEmpty: false, // Hide team members with no pending tasks
    shiftBoardFilter: '', // Filter shift board list by shift
    teamViewSettings: { visibleShifts: [] }, // User's preferred shifts to view
    calendarMonth: null, // { year, month } for calendar view; null = current month
    projectAssigneeFilter: '', // Project view assignee filter (works in all view modes)
    projectSortBy: '', // Project view sort key (works in all view modes)
    undoStack: [], // Recent destructive actions available for undo (bounded to 10)
    // Unified Team Workspace state (Cards / Rows / Timeline / Matrix)
    teamWorkspace: {
      mode: 'cards',                 // 'cards' | 'rows' | 'timeline' | 'matrix'
      search: '',                    // free-text search across member names and task text
      overloadedOnly: false,         // show only members with composite score >= 80
      projectFilter: '',             // restrict view to members who have tasks on this project id
      rowsSortBy: 'utilization',     // 'name' | 'role' | 'active' | 'overdue' | 'blocked' | 'utilization'
      rowsSortDir: 'desc',           // 'asc' | 'desc'
      rowsExpanded: {},              // { [userId]: boolean } — expanded rows in Rows mode
      timelineRange: 14,             // 7 | 14 | 30 — days forward for Timeline mode
      timelineStart: null            // ISO date string; null means today
    },
    // Callbacks workspace state.
    callbacksView: {
      scope: 'mine',       // 'mine' | 'team' | 'all'
      status: 'active',    // 'active' | 'pending' | 'overdue' | 'completed' | 'cancelled' | 'all'
      search: '',
      assigneeFilter: '',
      shiftFilter: '',
      dateFilter: '',      // ISO date; empty = all dates
      dismissedAlertIds: [] // user-dismissed overdue alert ids (for the banner)
    },
    // Unified Shift Board workspace state (Day / Week / Coverage)
    shiftWorkspace: {
      mode: 'day',                   // 'day' | 'week' | 'coverage'
      date: null,                    // ISO date — active Day-mode date; null = today
      weekStart: null,               // ISO date — Monday of the visible week; null = current week
      search: '',                    // free-text search by member name
      roleFilter: '',                // '' | 'upper' | 'manager' | 'lead' | 'employee'
      shiftFilter: '',               // '' | shiftId | 'off' — restrict day mode to one shift
      showUnassignedOnly: false,     // only members with no shift in the visible range
      selectedUsers: []              // array of userIds selected for bulk-assign
    }
  };


  // ========== UI RENDERING ==========
  const UI = {
    // Show a transient toast. Pass an `action` object to append a clickable button
    // (e.g. an Undo). Duration is extended slightly for actionable toasts so users
    // have time to click.
    //
    // showToast('Task deleted', { label: 'Undo', onClick: () => {...} })
    showToast(message, optsOrDuration) {
      let duration = 3000;
      let action = null;
      if (typeof optsOrDuration === 'number') {
        duration = optsOrDuration;
      } else if (optsOrDuration && typeof optsOrDuration === 'object') {
        if (optsOrDuration.duration) duration = optsOrDuration.duration;
        if (optsOrDuration.label && typeof optsOrDuration.onClick === 'function') {
          action = { label: optsOrDuration.label, onClick: optsOrDuration.onClick };
          if (!optsOrDuration.duration) duration = 6000;
        }
      }

      const container = document.getElementById('toastContainer');
      const toast = document.createElement('div');
      toast.className = 'toast' + (action ? ' toast-actionable' : '');
      toast.innerHTML = `<span class="toast-message">${escapeHtml(message)}</span>`;
      if (action) {
        const btn = document.createElement('button');
        btn.className = 'toast-action';
        btn.textContent = action.label;
        btn.addEventListener('click', () => {
          try { action.onClick(); } catch (e) { console.error('Toast action error:', e); }
          toast.remove();
        });
        toast.appendChild(btn);
      }
      container.appendChild(toast);
      setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
      }, duration);
    },

    updateCurrentUserDisplay() {
      const user = Store.getCurrentUser();
      if (!user) return;

      document.getElementById('currentUserAvatar').textContent = getInitials(user.name);
      document.getElementById('currentUserAvatar').style.background = user.color || getRoleColor(user.role);
      document.getElementById('currentUserName').textContent = user.name;
      document.getElementById('currentUserRole').textContent = getRoleLabel(user.role);
      document.getElementById('currentUserRole').className = `user-role role-${user.role}`;

      // Populate dropdown
      const dropdown = document.getElementById('userDropdown');
      dropdown.innerHTML = Store.users.map(u => `
        <div class="user-dropdown-item ${u.id === user.id ? 'active' : ''}" data-user-id="${u.id}">
          <div class="user-avatar" style="background:${u.color};width:32px;height:32px;font-size:0.75rem;">${getInitials(u.name)}</div>
          <div>
            <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(u.name)}</div>
            <div style="font-size:0.7rem;color:var(--text-muted);">${getRoleLabel(u.role)}</div>
          </div>
        </div>
      `).join('');

      // Show/hide team section based on role
      const currentUser = Store.getCurrentUser();
      const subordinates = Store.getSubordinates(currentUser.id);
      document.getElementById('teamSection').classList.toggle('hidden', subordinates.length === 0 && getRoleLevel(currentUser.role) < 3);
    },

    updateCounts() {
      const today = getToday();
      const weekEnd = getWeekEnd();
      const currentUser = Store.getCurrentUser();
      const uid = currentUser.id;

      // Single-pass tally (was 7 separate .filter() passes)
      const visibleItems = this.getVisibleItems();
      const counts = { all: 0, my: 0, delegated: 0, today: 0, week: 0, overdue: 0, done: 0 };
      for (const i of visibleItems) {
        if (i.done) { counts.done++; continue; }
        if (i.archived) continue;
        counts.all++;
        if (i.assigneeId === uid) counts.my++;
        if (i.createdById === uid && i.assigneeId !== uid) counts.delegated++;
        if (i.date === today) counts.today++;
        if (i.date && i.date >= today && i.date <= weekEnd) counts.week++;
        if (i.date && i.date < today) counts.overdue++;
      }

      Object.keys(counts).forEach(key => {
        const el = document.getElementById(`count-${key}`);
        if (el) el.textContent = counts[key];
      });

      // Update delegation counts
      const delegatedByMe = Store.getDelegatedByMe(currentUser.id);
      const delegatedToMe = Store.getDelegatedToMe(currentUser.id);
      
      const delegatedOutgoingEl = document.getElementById('count-delegated-outgoing');
      const delegatedIncomingEl = document.getElementById('count-delegated-incoming');
      if (delegatedOutgoingEl) delegatedOutgoingEl.textContent = delegatedByMe.filter(i => !i.done).length;
      if (delegatedIncomingEl) delegatedIncomingEl.textContent = delegatedToMe.filter(i => !i.done).length;
    },

    updateStats() {
      const today = getToday();
      const visibleItems = this.getVisibleItems();

      // Single-pass tally (was 4 separate .filter() passes)
      let total = 0, completed = 0, inProgress = 0, overdue = 0;
      for (const i of visibleItems) {
        if (i.done) { completed++; total++; continue; }
        if (i.archived) continue;
        total++;
        inProgress++;
        if (i.date && i.date < today) overdue++;
      }
      document.getElementById('statTotal').textContent = total;
      document.getElementById('statCompleted').textContent = completed;
      document.getElementById('statInProgress').textContent = inProgress;
      document.getElementById('statOverdue').textContent = overdue;
    },

    getVisibleItems() {
      const currentUser = Store.getCurrentUser();
      const visibleProjects = Store.getVisibleProjects(currentUser.id);
      const visibleProjectIds = visibleProjects.map(p => p.id);

      return Store.items.filter(i => {
        // My Workspace now shows ONLY personal tasks/projects
        // Tasks without a project — show if assigned to, delegated by,
        // or created by the current user. This ensures that if you jot
        // down a quick task with no project (or delegate one to someone
        // else without a project), you can still find it in All Tasks /
        // My Tasks rather than it silently disappearing.
        if (!i.pid) {
          return i.assigneeId === currentUser.id || i.createdById === currentUser.id;
        }
        // Tasks in visible projects
        if (visibleProjectIds.includes(i.pid)) {
          const project = Store.getProject(i.pid);
          // Only show tasks from personal projects in My Workspace
          if (project.privacy === 'personal') {
            return i.assigneeId === currentUser.id || i.createdById === currentUser.id;
          }
          // Team project tasks are NOT shown in My Workspace
          return false;
        }
        return false;
      });
    },

    renderSidebar() {
      const currentUser = Store.getCurrentUser();
      const visibleProjects = Store.getVisibleProjects(currentUser.id);

      // Separate personal and team projects
      const personalProjects = visibleProjects.filter(p => p.privacy === 'personal');
      const teamProjects = visibleProjects.filter(p => p.privacy !== 'personal');

      // Precompute per-project totals + risk signals in a single pass over items.
      const today = getToday();
      const soonCutoff = new Date(); soonCutoff.setDate(soonCutoff.getDate() + 2);
      const soonIso = soonCutoff.toISOString().split('T')[0];
      const totalsByProject = Object.create(null);
      for (const it of Store.items) {
        if (!it.pid || it.archived) continue;
        let bucket = totalsByProject[it.pid];
        if (!bucket) bucket = totalsByProject[it.pid] = { total: 0, done: 0, overdue: 0, atRisk: 0, blocked: 0 };
        bucket.total++;
        if (it.done) { bucket.done++; continue; }
        if (it.status === 'blocked') bucket.blocked++;
        if (it.date && it.date < today) bucket.overdue++;
        else if (it.date && it.date <= soonIso && it.status !== 'in-progress') bucket.atRisk++;
      }

      const riskDot = (b) => {
        if (!b) return '';
        if (b.overdue > 0) return `<span class="sidebar-risk-dot red" title="${b.overdue} overdue"></span>`;
        if (b.atRisk > 0 || b.blocked > 0) return `<span class="sidebar-risk-dot amber" title="${b.atRisk + b.blocked} at risk"></span>`;
        return '';
      };

      // Render team projects in the main Projects section
      const projectsContainer = document.getElementById('sidebarProjects');
      projectsContainer.innerHTML = teamProjects.map(p => {
        const b = totalsByProject[p.id] || { total: 0, done: 0 };
        const progress = b.total > 0 ? Math.round((b.done / b.total) * 100) : 0;
        const isActive = State.currentView === 'project' && State.currentProjectId === p.id;

        return `
          <button class="sidebar-item ${isActive ? 'active' : ''}" data-view="project" data-project-id="${p.id}">
            <span>${p.icon}</span>
            <span style="flex:1;">${escapeHtml(p.name)}</span>
            ${riskDot(b)}
            <div class="sidebar-ring" style="background: conic-gradient(${p.color} ${progress}%, var(--border) 0);"></div>
          </button>
        `;
      }).join('');

      // Render personal projects at the bottom of My Workspace section
      const personalProjectsContainer = document.getElementById('sidebarPersonalProjects');
      if (personalProjectsContainer) {
        personalProjectsContainer.innerHTML = `
          <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;">
              <div style="font-size:0.7rem;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);">Personal Projects</div>
              <button class="sidebar-add-btn" id="addPersonalProjectBtn" title="Add Personal Project" style="padding:4px 8px;font-size:0.8rem;">+</button>
            </div>
            ${personalProjects.length > 0 ? personalProjects.map(p => {
              const b = totalsByProject[p.id] || { total: 0, done: 0 };
              const progress = b.total > 0 ? Math.round((b.done / b.total) * 100) : 0;
              const isActive = State.currentView === 'project' && State.currentProjectId === p.id;

              return `
                <button class="sidebar-item ${isActive ? 'active' : ''}" data-view="project" data-project-id="${p.id}">
                  <span>${p.icon}</span>
                  <span style="flex:1;">${escapeHtml(p.name)}</span>
                  <span class="project-privacy personal">🔒</span>
                  ${riskDot(b)}
                  <div class="sidebar-ring" style="background: conic-gradient(${p.color} ${progress}%, var(--border) 0);"></div>
                </button>
              `;
            }).join('') : '<div style="padding:8px 12px;font-size:0.8rem;color:var(--text-muted);">No personal projects</div>'}
          </div>
        `;
      }

      const teamContainer = document.getElementById('sidebarTeam');
      // Remove individual team members from sidebar - manage them in Team Overview instead
      teamContainer.innerHTML = '';

      // Hide shift management features from employees (role level < 2)
      const shiftsSection = document.getElementById('shiftsSection');
      const shiftsSectionHeader = shiftsSection?.querySelector('.sidebar-section-header');
      const manageShiftsBtn = document.getElementById('manageShiftsBtn');
      const shiftBoardBtn = document.querySelector('[data-view="shifts"]');
      const shiftScheduleBtn = document.querySelector('[data-view="shiftSchedule"]');
      
      if (shiftsSection) {
        const userRoleLevel = getRoleLevel(currentUser.role);
        const isEmployee = userRoleLevel < 2; // Employees are level 1
        
        // Update section header for employees
        if (shiftsSectionHeader) {
          shiftsSectionHeader.innerHTML = isEmployee 
            ? '<div class="sidebar-section-header">My Schedule</div>'
            : '<div class="sidebar-section-header">Shift Management<button class="sidebar-add-btn" id="manageShiftsBtn" title="Manage Shifts">⚙️</button></div>';
        }
        
        // Hide manage shifts button and shift board for employees
        if (manageShiftsBtn) {
          manageShiftsBtn.style.display = isEmployee ? 'none' : 'block';
        }
        if (shiftBoardBtn) {
          shiftBoardBtn.style.display = isEmployee ? 'none' : 'flex';
        }
        
        // Always show My Schedule and current shift info for everyone
        if (shiftScheduleBtn) {
          shiftScheduleBtn.style.display = 'flex';
        }
      }

      // ============================================================
      //           ROLE-BASED SIDEBAR SECTION GATING
      // ------------------------------------------------------------
      // Level 1 (employee): Hide Team Workspace, Manager Dashboard,
      // Add-Team-Member button, and the Team section entirely.
      // Level 2+ (lead / manager / upper): show everything.
      // Level 3+ (manager / upper): also show the Dashboard entry.
      // Employees always retain their own My Workspace, Delegations,
      // Escalations, Shift Schedule, Callbacks, and personal projects.
      // ============================================================
      const level = getRoleLevel(currentUser.role);
      const isEmployee = level < 2;

      // Team section (Team Workspace + Add Team Member button).
      const teamSection = document.getElementById('teamSection');
      if (teamSection) teamSection.classList.toggle('hidden', isEmployee);

      // Manager Dashboard — lead, manager, and upper (matches prior setup).
      const dashBtn = document.getElementById('dashboardSidebarBtn');
      if (dashBtn) dashBtn.style.display = level >= 2 ? 'flex' : 'none';

      // Apply the body-level role class so CSS can gate role-only UI bits
      // (e.g. .role-upper-only, .role-lead-plus).
      document.body.classList.toggle('role-employee', level === 1);
      document.body.classList.toggle('role-lead-plus', level >= 2);
      document.body.classList.toggle('role-manager-plus', level >= 3);
      document.body.classList.toggle('role-upper', level >= 4);

      this.renderNotesSidebar();
    },

    renderNotesSidebar() {
      const wrap = document.getElementById('sidebarNotebooks');
      if (!wrap) return;
      const books = (Store.notesNotebooks || []).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      wrap.innerHTML = books.length ? books.map(nb => {
        const active = State.currentView === 'notes' && State.notesNotebookId === nb.id;
        return `
          <button class="sidebar-item ${active ? 'active' : ''}" data-view="notes" data-notebook-id="${nb.id}">
            <span>${nb.icon || '📘'}</span>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(nb.name || 'Untitled')}</span>
            <span class="sidebar-count">${(nb.pages || []).length}</span>
          </button>
        `;
      }).join('') : `<div style="padding:8px 12px;font-size:0.8rem;color:var(--text-muted);">No notebooks yet</div>`;
    },

    renderAssigneeSelects() {
      const currentUser = Store.getCurrentUser();
      const delegable = Store.getDelegableUsers(currentUser.id);

      const optionsHtml = `
        <option value="${currentUser.id}">👤 Me</option>
        ${delegable.filter(u => u.id !== currentUser.id).map(u => `<option value="${u.id}">${getInitials(u.name)} ${escapeHtml(u.name)}</option>`).join('')}
      `;

      ['inputAssignee', 'projectInputAssignee', 'editAssignee', 'bulkAssignee'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = id === 'bulkAssignee' ? `<option value="">Reassign</option>` + optionsHtml : optionsHtml;
      });
    },

    renderProjectSelects() {
      const currentUser = Store.getCurrentUser();
      const visibleProjects = Store.getVisibleProjects(currentUser.id);

      const optionsHtml = `
        <option value="">📁 No Project</option>
        ${visibleProjects.map(p => `<option value="${p.id}">${p.icon} ${escapeHtml(p.name)}</option>`).join('')}
      `;

      ['inputProject', 'editProject', 'bulkProject'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = id === 'bulkProject' ? `<option value="">Move to Project</option>` + visibleProjects.map(p => `<option value="${p.id}">${p.icon} ${escapeHtml(p.name)}</option>`).join('') : optionsHtml;
      });
    },

    renderTeamSelects() {
      const currentUser = Store.getCurrentUser();
      const delegable = Store.getDelegableUsers(currentUser.id);

      const optionsHtml = delegable.map(u =>
        `<option value="${u.id}">${escapeHtml(u.name)} (${getRoleLabel(u.role)})</option>`
      ).join('');

      ['newProjectTeam', 'newUserReportsTo'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          if (id === 'newUserReportsTo') {
            el.innerHTML = `<option value="">None (Top Level)</option>` + 
              Store.users.map(u => `<option value="${u.id}">${escapeHtml(u.name)} (${getRoleLabel(u.role)})</option>`).join('');
          } else {
            el.innerHTML = optionsHtml;
          }
        }
      });
    },

    getFilteredItems(filter, projectId = null, assigneeId = null) {
      const today = getToday();
      const weekEnd = getWeekEnd();
      const currentUser = Store.getCurrentUser();

      let items;

      if (projectId) {
        items = Store.getVisibleTasksForProject(currentUser.id, projectId);
      } else if (assigneeId) {
        items = Store.items.filter(i => i.assigneeId === assigneeId);
      } else if (filter === 'team') {
        items = Store.getTeamTasks(currentUser.id);
      } else {
        items = this.getVisibleItems();
      }

      if (State.searchQuery) {
        const q = State.searchQuery.toLowerCase();
        items = items.filter(i => {
          const taskMatch = (i.text || '').toLowerCase().includes(q);
          const projectMatch = (Store.getProject(i.pid)?.name || '').toLowerCase().includes(q);
          const assigneeMatch = (Store.getUser(i.assigneeId)?.name || '').toLowerCase().includes(q);
          const creatorMatch = (Store.getUser(i.createdById)?.name || '').toLowerCase().includes(q);
          return taskMatch || projectMatch || assigneeMatch || creatorMatch;
        });
      }

      switch (filter) {
        case 'team':
          return items.filter(i => !i.done && !i.archived);
        case 'my':
          return items.filter(i => i.assigneeId === currentUser.id && !i.done && !i.archived);
        case 'delegated':
          return items.filter(i => i.createdById === currentUser.id && i.assigneeId !== currentUser.id && !i.done && !i.archived);
        case 'today':
          return items.filter(i => i.date === today && !i.done && !i.archived);
        case 'week':
          return items.filter(i => i.date && i.date >= today && i.date <= weekEnd && !i.done && !i.archived);
        case 'overdue':
          return items.filter(i => i.date && i.date < today && !i.done && !i.archived);
        case 'done':
          return items.filter(i => i.done);
        case 'backlog':
          return items.filter(i => !i.date && !i.done && !i.archived);
        default:
          return items.filter(i => !i.done && !i.archived);
      }
    },

    getDueBadge(item) {
      if (!item.date || item.done) return '';
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const dueDate = new Date(item.date + 'T00:00:00');
      const diffDays = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));

      if (diffDays < 0) return `<span class="task-badge badge-overdue">⚠️ ${Math.abs(diffDays)}d overdue</span>`;
      if (diffDays === 0) return `<span class="task-badge badge-today">📍 Today</span>`;
      if (diffDays === 1) return `<span class="task-badge">📅 Tomorrow</span>`;
      return `<span class="task-badge">📅 ${diffDays}d</span>`;
    },

    renderTaskRow(item) {
      const project = item.pid ? Store.getProject(item.pid) : null;
      const assignee = item.assigneeId ? Store.getUser(item.assigneeId) : null;
      const creator = item.createdById ? Store.getUser(item.createdById) : null;
      const currentUser = Store.getCurrentUser();

      const bgColor = project ? hexToRgba(project.color, 0.08) : 'transparent';
      // Priority stripe — a left border that mirrors the same palette used
      // everywhere else (high=red, medium=amber, low=green, urgent=pink).
      // Without this the card was tinted only by the project's colour, so
      // a glance at a list couldn't tell high-vs-low-priority items apart.
      const _prioPalette = { urgent: '#ec4899', high: '#ef4444', medium: '#f59e0b', low: '#10b981' };
      const _prioHex = _prioPalette[item.priority] || '#6b7280';
      const status = item.status || (item.done ? 'done' : 'todo');
      const statusLabel = status === 'in-progress' ? 'In Progress' : status === 'in-review' ? 'In Review' : status.charAt(0).toUpperCase() + status.slice(1);

      // Hide checkbox for delegated tasks where current user is not the assignee
      const isDelegatedToOthers = item.createdById === currentUser.id && item.assigneeId && item.assigneeId !== currentUser.id;
      const checkbox = item.type === 'task'
        ? (isDelegatedToOthers
            ? `<div class="task-checkbox" style="visibility:hidden;" aria-hidden="true"></div>`
            : `<div class="task-checkbox" role="checkbox" tabindex="0" aria-checked="${item.done ? 'true' : 'false'}" aria-label="${item.done ? 'Mark task incomplete' : 'Mark task complete'}" data-id="${item.id}">${item.done ? '✓' : ''}</div>`)
        : `<div class="event-indicator" aria-hidden="true"></div>`;

      const bulkCheckbox = State.selectedTasks.length > 0 ? `
        <div class="bulk-checkbox ${State.selectedTasks.includes(item.id) ? 'selected' : ''}" role="checkbox" tabindex="0" aria-checked="${State.selectedTasks.includes(item.id) ? 'true' : 'false'}" aria-label="Select task for bulk actions" data-id="${item.id}" data-action="bulk-select">${State.selectedTasks.includes(item.id) ? '✓' : ''}</div>
      ` : '';

      const dueBadge = this.getDueBadge(item);
      const priorityClass = `badge-${item.priority}`;
      const statusBadge = `<span class="task-status status-${status}">${statusLabel}</span>`;
      const recurBadge = item.recurrence && item.recurrence !== 'none' ? `<span class="task-badge">🔁 ${item.recurrence}</span>` : '';
      const timeBadge = item.time ? `<span class="task-badge">🕐 ${item.time}</span>` : '';

      // Dependencies
      const canStart = Store.canStartTask(item.id);
      const blockedTasks = Store.getBlockedTasks(item.id);
      const dependencyBadge = item.dependsOn && item.dependsOn.length > 0 ? `
        <span class="dependency-indicator ${canStart ? 'ready' : 'blocked'}" title="Depends on ${item.dependsOn.length} task(s)">
          🔗 ${item.dependsOn.length} ${canStart ? '✓' : '⏸'}
        </span>
      ` : '';
      const blocksBadge = blockedTasks.length > 0 ? `
        <span class="task-badge" title="Blocks ${blockedTasks.length} task(s)">🔗 Blocks ${blockedTasks.length}</span>
      ` : '';

      // Time tracking
      const timeEstimate = item.timeEstimate || 0;
      const timeSpent = item.timeSpent || 0;
      const timeProgress = timeEstimate > 0 ? Math.min(100, (timeSpent / timeEstimate) * 100) : 0;
      const timeTrackingBadge = timeEstimate > 0 ? `
        <div class="task-time-info">
          <span class="time-estimate">⏱️ ${timeEstimate}m</span>
          ${timeSpent > 0 ? `<span class="time-spent">${timeSpent}m</span>` : ''}
          ${timeEstimate > 0 ? `<div class="time-progress"><div class="time-progress-bar" style="width:${timeProgress}%"></div></div>` : ''}
        </div>
      ` : '';

      // Attachments
      const attachments = item.attachments || [];
      const attachmentBadge = attachments.length > 0 ? `
        <span class="task-attachments-count" title="${attachments.length} attachment(s)">📎 ${attachments.length}</span>
      ` : '';

      const projectBadge = project ? `<span class="task-badge">${project.icon} ${escapeHtml(project.name)}</span>` : '';

      // Only show assignee if different from current user
      const assigneeBadge = (assignee && assignee.id !== currentUser.id) ? `
        <span class="assignee-badge">
          <span class="assignee-avatar" style="background:${assignee.color}">${getInitials(assignee.name)}</span>
          ${escapeHtml(assignee.name.split(' ')[0])}
        </span>` : '';

      const delegatedBadge = (creator && creator.id !== item.assigneeId && creator.id !== currentUser.id) ?
        `<span class="task-badge" style="background:var(--accent-muted);color:var(--accent);">📤 from ${escapeHtml(creator.name.split(' ')[0])}</span>` : '';

      return `
        <div class="task-row priority-${item.priority || 'medium'} ${item.done ? 'done' : ''} ${State.selectedTasks.length > 0 ? 'bulk-mode' : ''}" style="background: ${bgColor}; border-left: 4px solid ${_prioHex};" data-id="${item.id}">
          ${bulkCheckbox}
          ${checkbox}
          <div class="task-content">
            <input type="text" class="task-text" value="${escapeHtml(item.text)}" data-id="${item.id}" data-field="text">
            <div class="task-meta">
              ${statusBadge}
              <span class="task-badge ${priorityClass}">${item.priority}</span>
              ${dueBadge} ${dependencyBadge} ${blocksBadge} ${recurBadge} ${timeBadge} ${projectBadge} ${assigneeBadge} ${delegatedBadge} ${timeTrackingBadge} ${attachmentBadge}
            </div>
          </div>
          <div class="task-controls">
            <select class="task-control" data-id="${item.id}" data-field="status" style="width:100px;">
              <option value="todo" ${status === 'todo' ? 'selected' : ''}>Todo</option>
              <option value="in-progress" ${status === 'in-progress' ? 'selected' : ''}>In Progress</option>
              <option value="in-review" ${status === 'in-review' ? 'selected' : ''}>In Review</option>
              <option value="blocked" ${status === 'blocked' ? 'selected' : ''}>Blocked</option>
              <option value="testing" ${status === 'testing' ? 'selected' : ''}>Testing</option>
              <option value="done" ${status === 'done' ? 'selected' : ''}>Done</option>
            </select>
            <select class="task-control" data-id="${item.id}" data-field="priority" style="width:70px;">
              <option value="low" ${item.priority === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${item.priority === 'medium' ? 'selected' : ''}>Med</option>
              <option value="high" ${item.priority === 'high' ? 'selected' : ''}>High</option>
            </select>
            <input type="date" class="task-control" value="${item.date || ''}" data-id="${item.id}" data-field="date" aria-label="Due date">
            <button class="task-btn task-detail-btn" data-id="${item.id}" data-action="details" title="View Details" aria-label="View task details">💬</button>
            <button class="task-btn" data-id="${item.id}" data-action="edit" title="Edit" aria-label="Edit task">✏️</button>
            <button class="task-btn danger" data-id="${item.id}" data-action="delete" title="Delete" aria-label="Delete task">🗑</button>
          </div>
        </div>`;
    },

    renderListView(container, items) {
      if (items.length === 0) {
        // Context-aware empty state with a helpful CTA based on active filter.
        const filter = State.currentFilter;
        const searchActive = State.searchQuery || Object.keys(State.advancedSearchCriteria).some(k => State.advancedSearchCriteria[k]);
        let icon = '📭', msg = 'No tasks found', sub = '', cta = '';
        if (searchActive) {
          icon = '🔍'; msg = 'No tasks match your search';
          sub = 'Try different keywords or clear the search to see all tasks.';
          cta = `<button class="btn btn-secondary btn-sm" id="emptyStateClearSearchBtn">Clear search</button>`;
        } else if (filter === 'today') {
          icon = '☀️'; msg = 'Nothing due today';
          sub = 'Enjoy the breathing room — or get a head start on upcoming work.';
          cta = `<button class="btn btn-primary btn-sm" onclick="document.getElementById('taskInput')?.focus()">+ Add a task</button>`;
        } else if (filter === 'overdue') {
          icon = '✅'; msg = 'No overdue tasks';
          sub = 'Great job staying on top of things!';
        } else if (filter === 'done') {
          icon = '🎯'; msg = 'Nothing completed yet';
          sub = 'Completed tasks will appear here.';
        } else if (filter === 'delegated') {
          icon = '📤'; msg = 'You haven\'t delegated any tasks';
          sub = 'Hand off work to your team from the Team view or add a task and choose an assignee.';
        } else {
          cta = `<button class="btn btn-primary btn-sm" onclick="document.getElementById('taskInput')?.focus()">+ Add your first task</button>`;
        }
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">${icon}</div>
            <div class="empty-state-text">${msg}</div>
            ${sub ? `<div class="empty-state-sub">${sub}</div>` : ''}
            ${cta ? `<div class="empty-state-cta">${cta}</div>` : ''}
          </div>`;
        // Inline handler for "clear search" CTA (kept local so we don't pollute global)
        const clearBtn = container.querySelector('#emptyStateClearSearchBtn');
        if (clearBtn) {
          clearBtn.addEventListener('click', () => {
            State.searchQuery = '';
            State.advancedSearchCriteria = {};
            const inp = document.getElementById('searchInput');
            if (inp) inp.value = '';
            Logic.route();
          });
        }
        return;
      }

      const groups = {};
      items.forEach(item => {
        const key = item.pid || '_unassigned';
        if (!groups[key]) groups[key] = [];
        groups[key].push(item);
      });

      let html = '';
      Object.keys(groups).forEach(key => {
        const groupItems = groups[key];
        let title = '📥 Unassigned';
        if (key !== '_unassigned') {
          const proj = Store.getProject(key);
          title = proj ? `${proj.icon} ${escapeHtml(proj.name)}` : 'Unknown Project';
        }
        html += `
          <div class="task-group">
            <div class="task-group-header">
              <span class="task-group-toggle">▼</span>
              <span class="task-group-title">${title}</span>
              <span class="task-group-count">${groupItems.length}</span>
            </div>
            <div class="task-group-items">${groupItems.map(item => this.renderTaskRow(item)).join('')}</div>
          </div>`;
      });
      container.innerHTML = html;
    },

    renderProjectTeamInfo(project) {
      const container = document.getElementById('projectTeamInfo');
      const currentUser = Store.getCurrentUser();

      if (project.privacy === 'personal') {
        container.innerHTML = `
          <span style="font-size:1.5rem;">🔒</span>
          <div>
            <div style="font-weight:600;">Personal Project</div>
            <div style="font-size:0.85rem;color:var(--text-sub);">Only visible to you</div>
          </div>
        `;
        return;
      }

      const teamIds = project.teamIds || [];

      // For employees, show limited info
      if (getRoleLevel(currentUser.role) <= 1 && !Store.settings.showAllProjectTasks) {
        const otherCount = teamIds.filter(id => id !== currentUser.id).length;
        container.innerHTML = `
          <span style="font-size:1.5rem;">👥</span>
          <div>
            <div style="font-weight:600;">Team Project</div>
            <div style="font-size:0.85rem;color:var(--text-sub);">${otherCount} other ${otherCount === 1 ? 'person' : 'people'} in this project</div>
          </div>
          <div style="margin-left:auto;font-size:0.8rem;color:var(--text-muted);">
            Enable "Show all tasks" in Settings to see everyone's tasks
          </div>
        `;
        return;
      }

      // For leads/managers/upper, show avatars
      const teamMembers = teamIds.map(id => Store.getUser(id)).filter(Boolean).slice(0, 5);
      const extraCount = Math.max(0, teamIds.length - 5);

      container.innerHTML = `
        <div class="project-team-avatars">
          ${teamMembers.map(u => `
            <span class="assignee-avatar" style="background:${u.color}" title="${escapeHtml(u.name)}">${getInitials(u.name)}</span>
          `).join('')}
          ${extraCount > 0 ? `<span class="assignee-avatar" style="background:var(--bg-hover);color:var(--text-sub);">+${extraCount}</span>` : ''}
        </div>
        <div>
          <div style="font-weight:600;">Team Project</div>
          <div style="font-size:0.85rem;color:var(--text-sub);">${teamIds.length} team ${teamIds.length === 1 ? 'member' : 'members'}</div>
        </div>
      `;
    },

    // ============================================================
    //                 UNIFIED TEAM WORKSPACE
    // ------------------------------------------------------------
    // The workspace replaces the former standalone "Team Overview"
    // and "Team Workload" screens. All four modes (Cards / Rows /
    // Timeline / Matrix) share a single computation pass and filter
    // bar.
    //
    // Data contract for the shared pass (computeTeamDataset):
    //   {
    //     members: User[],                         // filter-applied
    //     byAssignee: { [userId]: MemberBucket },  // precomputed
    //     totals: { completed, pending, overloaded, avgUtilization },
    //     todayIso: string
    //   }
    // where MemberBucket = {
    //     pending: Item[], completed: Item[],
    //     overdue: Item[], blocked: Item[],
    //     dueThisWeek: Item[], estimateMin: number,
    //     score: number   // composite utilization 0–100
    //   }
    //
    // The composite score weights task count, estimate load, and
    // overdue urgency so it stays meaningful even when most tasks
    // have no timeEstimate (the previous formula always returned 0).
    // ============================================================

    // Returns a precomputed bucket for a single user. Expects that
    // the caller has already screened for active (non-done, non-archived)
    // items; `allItems` defaults to Store.items.
    computeMemberWorkload(userId, todayIso, weekEndIso, allItems) {
      const items = allItems || Store.items;
      const today = todayIso || getToday();
      const weekEnd = weekEndIso || getWeekEnd();
      const bucket = {
        pending: [], completed: [], overdue: [],
        blocked: [], dueThisWeek: [], estimateMin: 0
      };
      for (const it of items) {
        if (it.assigneeId !== userId) continue;
        if (it.archived) continue;
        if (it.done) { bucket.completed.push(it); continue; }
        bucket.pending.push(it);
        if (it.status === 'blocked') bucket.blocked.push(it);
        if (it.date && it.date < today) bucket.overdue.push(it);
        else if (it.date && it.date <= weekEnd) bucket.dueThisWeek.push(it);
        bucket.estimateMin += it.timeEstimate || 0;
      }
      // Composite utilization score (0–100). Task count and estimate
      // each cap at 100; overdue adds urgency pressure.
      const countLoad = Math.min(100, (bucket.pending.length / 15) * 100); // 15 pending = 100%
      const capacityMin = 40 * 60; // 40h / week
      const estimateLoad = Math.min(100, (bucket.estimateMin / capacityMin) * 100);
      const overdueUrgency = Math.min(100, (bucket.overdue.length / 5) * 100); // 5 overdue = 100%
      bucket.score = Math.round(0.4 * countLoad + 0.4 * estimateLoad + 0.2 * overdueUrgency);
      bucket.score = Math.max(0, Math.min(100, bucket.score));
      return bucket;
    },

    // Single-pass builder for every filter-applied member bucket +
    // aggregate counters. Returns the dataset used by every mode.
    computeTeamDataset() {
      const currentUser = Store.getCurrentUser();
      const todayIso = getToday();
      const weekEndIso = getWeekEnd();

      // Determine visible users based on role.
      let members;
      if (getRoleLevel(currentUser.role) >= 4) members = Store.users.slice();
      else members = [currentUser, ...Store.getSubordinates(currentUser.id)];

      const ws = State.teamWorkspace;

      // Apply filters from the shared filter bar.
      if (State.teamRoleFilter) members = members.filter(u => u.role === State.teamRoleFilter);
      if (State.teamOnlyReports) {
        const reportIds = new Set(Store.getSubordinates(currentUser.id).map(u => u.id));
        members = members.filter(u => reportIds.has(u.id));
      }
      if (State.teamShiftFilter) {
        members = members.filter(u => {
          const shift = Store.getUserShift(u.id, todayIso);
          if (State.teamShiftFilter === 'off') return !shift;
          return shift && shift.id === State.teamShiftFilter;
        });
      }
      if (ws.projectFilter) {
        const pid = ws.projectFilter;
        const membersOnProject = new Set();
        for (const it of Store.items) {
          if (it.pid === pid && it.assigneeId) membersOnProject.add(it.assigneeId);
        }
        members = members.filter(u => membersOnProject.has(u.id));
      }

      // Build per-member buckets in one pass (avoids repeated O(N) filters).
      const byAssignee = Object.create(null);
      const memberIds = new Set(members.map(m => m.id));
      let teamCompleted = 0, teamPending = 0;
      for (const it of Store.items) {
        if (it.done) teamCompleted++;
        else if (!it.archived) teamPending++;
        if (!it.assigneeId || !memberIds.has(it.assigneeId)) continue;
        let b = byAssignee[it.assigneeId];
        if (!b) {
          b = byAssignee[it.assigneeId] = {
            pending: [], completed: [], overdue: [],
            blocked: [], dueThisWeek: [], estimateMin: 0
          };
        }
        if (it.archived) continue;
        if (it.done) { b.completed.push(it); continue; }
        b.pending.push(it);
        if (it.status === 'blocked') b.blocked.push(it);
        if (it.date && it.date < todayIso) b.overdue.push(it);
        else if (it.date && it.date <= weekEndIso) b.dueThisWeek.push(it);
        b.estimateMin += it.timeEstimate || 0;
      }
      // Fill in missing users (no items at all) with empty buckets + score.
      for (const m of members) {
        if (!byAssignee[m.id]) {
          byAssignee[m.id] = {
            pending: [], completed: [], overdue: [],
            blocked: [], dueThisWeek: [], estimateMin: 0
          };
        }
        const b = byAssignee[m.id];
        const countLoad = Math.min(100, (b.pending.length / 15) * 100);
        const capacityMin = 40 * 60;
        const estimateLoad = Math.min(100, (b.estimateMin / capacityMin) * 100);
        const overdueUrgency = Math.min(100, (b.overdue.length / 5) * 100);
        b.score = Math.max(0, Math.min(100, Math.round(0.4 * countLoad + 0.4 * estimateLoad + 0.2 * overdueUrgency)));
      }

      // Apply filters that depend on computed buckets (must run after
      // score is attached).
      if (State.teamHideEmpty) members = members.filter(u => (byAssignee[u.id]?.pending.length || 0) > 0);
      if (ws.overloadedOnly) members = members.filter(u => (byAssignee[u.id]?.score || 0) >= 80);

      // Text search across member names + their pending task texts.
      if (ws.search) {
        const q = ws.search.toLowerCase().trim();
        if (q) {
          members = members.filter(u => {
            if (u.name.toLowerCase().includes(q)) return true;
            const b = byAssignee[u.id];
            if (!b) return false;
            return b.pending.some(t => (t.text || '').toLowerCase().includes(q));
          });
        }
      }

      // Aggregate totals
      let overloaded = 0, scoreSum = 0;
      for (const m of members) {
        const s = byAssignee[m.id]?.score || 0;
        scoreSum += s;
        if (s >= 80) overloaded++;
      }
      const avgUtilization = members.length > 0 ? Math.round(scoreSum / members.length) : 0;

      return {
        members,
        byAssignee,
        totals: { completed: teamCompleted, pending: teamPending, overloaded, avgUtilization },
        todayIso,
        weekEndIso
      };
    },

    // Project health aggregate (used by project page header strip +
    // sidebar risk dots). Runs in O(items).
    computeProjectHealth(projectId) {
      const today = getToday();
      const weekEnd = getWeekEnd();
      const soonCutoff = new Date(); soonCutoff.setDate(soonCutoff.getDate() + 2);
      const soonIso = soonCutoff.toISOString().split('T')[0];
      const sevenAgo = Date.now() - 7 * 86400000;

      const health = {
        total: 0, done: 0, pending: 0,
        overdue: 0, blocked: 0, dueThisWeek: 0, atRisk: 0,
        velocity: 0,                    // tasks completed in last 7d
        byAssignee: Object.create(null) // per-member project-scoped buckets
      };

      for (const it of Store.items) {
        if (it.pid !== projectId) continue;
        if (it.archived) continue;
        health.total++;
        if (it.done) {
          health.done++;
          if ((it.updatedAt || 0) >= sevenAgo) health.velocity++;
        } else {
          health.pending++;
          if (it.status === 'blocked') health.blocked++;
          if (it.date && it.date < today) health.overdue++;
          else if (it.date && it.date <= weekEnd) health.dueThisWeek++;
          if (it.date && it.date <= soonIso && it.status !== 'in-progress') health.atRisk++;
        }
        if (it.assigneeId) {
          let b = health.byAssignee[it.assigneeId];
          if (!b) b = health.byAssignee[it.assigneeId] = { pending: 0, overdue: 0, blocked: 0, done: 0, estimateMin: 0 };
          if (it.done) b.done++;
          else {
            b.pending++;
            if (it.status === 'blocked') b.blocked++;
            if (it.date && it.date < today) b.overdue++;
            b.estimateMin += it.timeEstimate || 0;
          }
        }
      }

      // Risk level: red if overdue > 0; amber if any at-risk and not already red.
      if (health.overdue > 0) health.risk = 'red';
      else if (health.atRisk > 0 || health.blocked > 0) health.risk = 'amber';
      else health.risk = 'green';

      return health;
    },

    // ============================================================
    //           SHIFT WORKSPACE SHARED DATA HELPERS
    // ------------------------------------------------------------
    // Used by Day / Week / Coverage modes so coverage numbers,
    // per-user task counts, and shift resolution stay consistent
    // across all views. All helpers are O(users * days + items).
    // ============================================================

    // Build a dataset for the shift workspace keyed by date ISO.
    // Days = array of ISO dates in range. For each day we return
    // { byShift: { shiftId|'off': [users] }, byUser: { userId: shift|null }, total }.
    computeShiftWorkspaceData(days) {
      const users = this.filterShiftUsers(Store.users);
      const byDate = Object.create(null);
      for (const d of days) {
        const dayMap = { byShift: Object.create(null), byUser: Object.create(null) };
        for (const u of users) {
          const sh = Store.getUserShift(u.id, d);
          const key = sh ? sh.id : 'off';
          dayMap.byUser[u.id] = sh || null;
          if (!dayMap.byShift[key]) dayMap.byShift[key] = [];
          dayMap.byShift[key].push(u);
        }
        byDate[d] = dayMap;
      }
      return { users, byDate };
    },

    // Apply the shift workspace filter bar to the user list. Shared
    // between all three modes so filters behave identically.
    filterShiftUsers(users) {
      const ws = State.shiftWorkspace;
      let list = users.slice();
      if (ws.roleFilter) list = list.filter(u => u.role === ws.roleFilter);
      if (ws.search) {
        const q = ws.search.toLowerCase().trim();
        if (q) list = list.filter(u => u.name.toLowerCase().includes(q));
      }
      if (ws.showUnassignedOnly) {
        const d = ws.mode === 'day' ? (ws.date || getToday()) : (ws.weekStart || this.getMondayIso(new Date()));
        list = list.filter(u => !Store.getUserShift(u.id, d));
      }
      // Alphabetical for stable layout.
      list.sort((a, b) => a.name.localeCompare(b.name));
      return list;
    },

    // Coverage summary for a specific date: headcount per shift + flags
    // for understaffed shifts (< 1 assignee). Used by the Day-mode
    // strip and the Coverage-mode bars.
    computeShiftCoverage(date) {
      const users = Store.users;
      const counts = Object.create(null);
      const targets = Object.create(null);
      let offDuty = 0;
      for (const sh of Store.shifts) { counts[sh.id] = 0; targets[sh.id] = sh.minStaff || 1; }
      for (const u of users) {
        const sh = Store.getUserShift(u.id, date);
        if (sh) counts[sh.id] = (counts[sh.id] || 0) + 1;
        else offDuty++;
      }
      const understaffed = Store.shifts
        .filter(s => (counts[s.id] || 0) < (s.minStaff || 1))
        .map(s => s.id);
      return { counts, targets, offDuty, understaffed, total: users.length };
    },

    // Compute a Monday-aligned ISO date string for a given input.
    getMondayIso(d) {
      const x = new Date(d);
      x.setHours(0, 0, 0, 0);
      const day = x.getDay();                  // 0=Sun..6=Sat
      const offset = day === 0 ? -6 : 1 - day; // shift back to Mon
      x.setDate(x.getDate() + offset);
      return x.toISOString().split('T')[0];
    },

    // Return an array of N ISO date strings starting at startIso.
    getDateRange(startIso, days) {
      const out = [];
      const start = new Date(startIso + 'T00:00:00');
      for (let i = 0; i < days; i++) {
        const d = new Date(start); d.setDate(d.getDate() + i);
        out.push(d.toISOString().split('T')[0]);
      }
      return out;
    },

    // ============================================================
    //                     WORKSPACE DISPATCHER
    // ============================================================
    renderTeamView() {
      const ws = State.teamWorkspace;
      // Keep DOM tabs in sync with state.
      document.querySelectorAll('.team-mode-tab').forEach(t => {
        const active = t.dataset.mode === ws.mode;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.team-mode-container').forEach(c => {
        c.classList.toggle('active', c.dataset.mode === ws.mode);
      });

      // Populate filter popover + saved view dropdowns (idempotent).
      this.syncTeamFilterPopover();
      this.syncTeamSavedViews();

      // Show timeline range only in timeline mode.
      const rangeWrap = document.getElementById('teamTimelineRangeWrapper');
      if (rangeWrap) rangeWrap.classList.toggle('hidden', ws.mode !== 'timeline');

      // Restore search input value.
      const searchEl = document.getElementById('teamWorkspaceSearch');
      if (searchEl && searchEl !== document.activeElement) searchEl.value = ws.search || '';

      const ds = this.computeTeamDataset();
      this.renderTeamAggregate(ds);
      this.renderTeamActiveFilters(ds);

      if (ws.mode === 'rows') this.renderTeamRows(ds);
      else if (ws.mode === 'timeline') this.renderTeamTimeline(ds);
      else if (ws.mode === 'matrix') this.renderTeamMatrix(ds);
      else this.renderTeamCards(ds);
    },

    // Populate the filter popover selects + checkboxes from state.
    syncTeamFilterPopover() {
      const shift = document.getElementById('teamFilterShift');
      if (shift) {
        const shifts = Store.shifts || [];
        shift.innerHTML = '<option value="">All shifts</option>' +
          shifts.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('') +
          '<option value="off">Off duty</option>';
        shift.value = State.teamShiftFilter || '';
      }
      const proj = document.getElementById('teamFilterProject');
      if (proj) {
        const projects = Store.getVisibleProjects(Store.currentUserId) || [];
        proj.innerHTML = '<option value="">All projects</option>' +
          projects.map(p => `<option value="${p.id}">${p.icon || ''} ${escapeHtml(p.name)}</option>`).join('');
        proj.value = State.teamWorkspace.projectFilter || '';
      }
      const role = document.getElementById('teamFilterRole');
      if (role) role.value = State.teamRoleFilter || '';
      const reports = document.getElementById('teamFilterOnlyReports');
      if (reports) reports.checked = !!State.teamOnlyReports;
      const hideEmpty = document.getElementById('teamFilterHideEmpty');
      if (hideEmpty) hideEmpty.checked = !!State.teamHideEmpty;
      const overloaded = document.getElementById('teamFilterOverloadedOnly');
      if (overloaded) overloaded.checked = !!State.teamWorkspace.overloadedOnly;
    },

    syncTeamSavedViews() {
      const sel = document.getElementById('teamSavedViewSelect');
      if (!sel) return;
      const views = Store.savedTeamViews || [];
      sel.innerHTML = '<option value="">Saved views…</option>' +
        views.map(v => `<option value="${v.id}">${escapeHtml(v.name)}</option>`).join('');
    },

    renderTeamAggregate(ds) {
      const sizeEl = document.getElementById('teamSize');
      const doneEl = document.getElementById('teamCompleted');
      const pendEl = document.getElementById('teamPending');
      const overEl = document.getElementById('teamOverloaded');
      const avgEl = document.getElementById('teamAvgUtilization');
      if (sizeEl) sizeEl.textContent = ds.members.length;
      if (doneEl) doneEl.textContent = ds.totals.completed;
      if (pendEl) pendEl.textContent = ds.totals.pending;
      if (overEl) overEl.textContent = ds.totals.overloaded;
      if (avgEl) avgEl.textContent = ds.totals.avgUtilization + '%';
    },

    renderTeamActiveFilters(ds) {
      const host = document.getElementById('teamActiveFilters');
      if (!host) return;
      const chips = [];
      const ws = State.teamWorkspace;
      if (State.teamRoleFilter) chips.push({ key: 'role', label: 'Role: ' + getRoleLabel(State.teamRoleFilter) });
      if (State.teamShiftFilter) {
        const s = State.teamShiftFilter === 'off' ? 'Off duty' : (Store.getShift(State.teamShiftFilter)?.name || 'Unknown');
        chips.push({ key: 'shift', label: 'Shift: ' + s });
      }
      if (State.teamOnlyReports) chips.push({ key: 'reports', label: 'Direct reports only' });
      if (State.teamHideEmpty) chips.push({ key: 'hideEmpty', label: 'Hide empty members' });
      if (ws.overloadedOnly) chips.push({ key: 'overloaded', label: 'Overloaded only' });
      if (ws.projectFilter) {
        const p = Store.getProject(ws.projectFilter);
        chips.push({ key: 'project', label: 'Project: ' + (p ? p.name : 'Unknown') });
      }
      if (ws.search) chips.push({ key: 'search', label: 'Search: "' + ws.search + '"' });
      host.innerHTML = chips.length === 0 ? '' :
        chips.map(c => `<button class="team-filter-chip" data-clear="${c.key}" title="Remove filter">${escapeHtml(c.label)} ✕</button>`).join('') +
        `<button class="team-filter-chip team-filter-chip-clear" data-clear="all" title="Clear all filters">Clear all</button>`;
    },

    // =================== CARDS MODE (upgraded Overview) ===================
    renderTeamCards(ds) {
      const container = document.getElementById('teamGrid');
      if (!container) return;
      const currentUser = Store.getCurrentUser();
      if (ds.members.length === 0) {
        container.innerHTML = this.renderTeamEmptyState();
        return;
      }
      container.innerHTML = ds.members.map(u => {
        const b = ds.byAssignee[u.id] || { pending: [], completed: [], overdue: [], blocked: [], dueThisWeek: [], score: 0 };
        const shift = Store.getUserShift(u.id, ds.todayIso);
        const ring = this.renderUtilizationRing(b.score);
        const badges = [];
        if (b.overdue.length > 0) badges.push(`<span class="team-badge danger" title="Overdue tasks">⚠ ${b.overdue.length} overdue</span>`);
        if (b.blocked.length > 0) badges.push(`<span class="team-badge warning" title="Blocked tasks">🚫 ${b.blocked.length} blocked</span>`);
        if (b.dueThisWeek.length > 0) badges.push(`<span class="team-badge" title="Due this week">📅 ${b.dueThisWeek.length} due this week</span>`);
        // Sort preview tasks: overdue first, then due-soonest, then others.
        const preview = b.pending.slice().sort((a, c) => {
          const ao = a.date && a.date < ds.todayIso ? 0 : 1;
          const co = c.date && c.date < ds.todayIso ? 0 : 1;
          if (ao !== co) return ao - co;
          if (!a.date && !c.date) return 0;
          if (!a.date) return 1;
          if (!c.date) return -1;
          return a.date.localeCompare(c.date);
        }).slice(0, 5);
        return `
          <div class="team-card" data-user-id="${u.id}">
            <div class="team-card-header">
              <div class="team-avatar" style="background:${u.color}">${getInitials(u.name)}</div>
              <div class="team-info">
                <div class="team-name">${escapeHtml(u.name)}${u.id === currentUser.id ? ' <span class="team-you-tag">(You)</span>' : ''}</div>
                <span class="team-role-badge role-${u.role}">${getRoleLabel(u.role)}</span>
                ${shift ? `<span class="team-shift-chip" style="--chip-color:${shift.color}">${escapeHtml(shift.name)}</span>` : ''}
              </div>
              ${ring}
            </div>
            ${badges.length > 0 ? `<div class="team-card-badges">${badges.join('')}</div>` : ''}
            <div class="team-card-stats">
              <div class="team-stat">
                <div class="team-stat-value">${b.pending.length}</div>
                <div class="team-stat-label">Pending</div>
              </div>
              <div class="team-stat">
                <div class="team-stat-value">${b.completed.length}</div>
                <div class="team-stat-label">Done</div>
              </div>
              <div class="team-stat">
                <div class="team-stat-value" style="color:${b.overdue.length > 0 ? 'var(--danger)' : 'inherit'}">${b.overdue.length}</div>
                <div class="team-stat-label">Overdue</div>
              </div>
              <div class="team-stat">
                <div class="team-stat-value">${Math.round(b.estimateMin / 60)}h</div>
                <div class="team-stat-label">Estimate</div>
              </div>
            </div>
            <div class="team-card-tasks">
              ${preview.map(t => this.renderTeamPreviewTask(t, ds.todayIso)).join('')}
              ${b.pending.length > preview.length ? `<button class="team-more-btn" data-user-id="${u.id}">+ ${b.pending.length - preview.length} more</button>` : ''}
              ${b.pending.length === 0 ? `<div class="team-empty-row">No pending tasks</div>` : ''}
            </div>
            <div class="team-card-action">
              <button class="btn btn-secondary btn-xs view-user-tasks-btn" data-user-id="${u.id}" aria-label="View tasks for ${escapeHtml(u.name)}">View Tasks</button>
              ${u.id !== currentUser.id ? `<button class="btn btn-secondary btn-xs delegate-btn" data-user-id="${u.id}" aria-label="Delegate to ${escapeHtml(u.name)}">+ Delegate</button>` : ''}
              ${b.score >= 80 || b.overdue.length > 0 ? `<button class="btn btn-primary btn-xs rebalance-btn" data-user-id="${u.id}" aria-label="Rebalance ${escapeHtml(u.name)}">⚖️ Rebalance</button>` : ''}
            </div>
          </div>
        `;
      }).join('');
    },

    // Small reusable utilization ring — uses conic-gradient so it
    // scales cleanly and inherits theme colors.
    renderUtilizationRing(score) {
      const clamped = Math.max(0, Math.min(100, score || 0));
      const tone = clamped >= 80 ? 'danger' : clamped >= 50 ? 'warning' : 'success';
      return `
        <div class="team-util-ring tone-${tone}" style="--score:${clamped}" role="img" aria-label="Utilization ${clamped} percent" title="Composite utilization (tasks + estimate + overdue)">
          <div class="team-util-ring-inner">${clamped}%</div>
        </div>
      `;
    },

    renderTeamPreviewTask(t, todayIso) {
      const dueBadge = t.date && t.date < todayIso
        ? '<span class="team-task-due overdue">overdue</span>'
        : t.date === todayIso
          ? '<span class="team-task-due today">today</span>'
          : t.date ? `<span class="team-task-due">${t.date.slice(5)}</span>` : '';
      const blocked = t.status === 'blocked' ? '<span class="team-task-blocked" title="Blocked">🚫</span>' : '';
      return `
        <div class="team-task-item" data-task-id="${t.id}">
          <div class="team-task-priority priority-${t.priority}"></div>
          <span class="team-task-text">${escapeHtml(t.text)}</span>
          ${blocked}
          ${dueBadge}
          <div class="team-task-actions">
            <button class="team-task-action-btn" data-act="open" data-task-id="${t.id}" aria-label="Open task details" title="Open details">👁</button>
            <button class="team-task-action-btn" data-act="reassign" data-task-id="${t.id}" aria-label="Reassign task" title="Reassign">↪</button>
            <button class="team-task-action-btn" data-act="priority" data-task-id="${t.id}" aria-label="Change priority" title="Priority">⚑</button>
          </div>
        </div>
      `;
    },

    renderTeamEmptyState() {
      return `
        <div class="team-empty-state">
          <div class="empty-state-icon">👥</div>
          <div class="empty-state-title">No team members match these filters</div>
          <div class="empty-state-sub">Try clearing a filter or switching to another mode.</div>
          <button class="btn btn-secondary btn-sm" id="teamFilterClearBtnEmpty">Clear filters</button>
        </div>
      `;
    },

    // =================== ROWS MODE (upgraded Workload) ===================
    renderTeamRows(ds) {
      const wrap = document.getElementById('teamRowsWrapper');
      if (!wrap) return;
      const currentUser = Store.getCurrentUser();
      const ws = State.teamWorkspace;
      if (ds.members.length === 0) {
        wrap.innerHTML = this.renderTeamEmptyState();
        return;
      }

      // Sort members per state.
      const sortDir = ws.rowsSortDir === 'asc' ? 1 : -1;
      const sorted = ds.members.slice().sort((a, b) => {
        const ba = ds.byAssignee[a.id] || {};
        const bb = ds.byAssignee[b.id] || {};
        let av, bv;
        switch (ws.rowsSortBy) {
          case 'name': av = a.name; bv = b.name; return av.localeCompare(bv) * sortDir;
          case 'role': av = getRoleLevel(a.role); bv = getRoleLevel(b.role); break;
          case 'active': av = ba.pending?.length || 0; bv = bb.pending?.length || 0; break;
          case 'overdue': av = ba.overdue?.length || 0; bv = bb.overdue?.length || 0; break;
          case 'blocked': av = ba.blocked?.length || 0; bv = bb.blocked?.length || 0; break;
          case 'utilization':
          default: av = ba.score || 0; bv = bb.score || 0;
        }
        return (av - bv) * sortDir;
      });

      const headerCell = (key, label) => {
        const active = ws.rowsSortBy === key;
        const arrow = active ? (ws.rowsSortDir === 'asc' ? '▲' : '▼') : '';
        return `<th class="${active ? 'active' : ''}" data-sort="${key}" tabindex="0" aria-sort="${active ? (ws.rowsSortDir === 'asc' ? 'ascending' : 'descending') : 'none'}">${label} <span class="sort-arrow">${arrow}</span></th>`;
      };

      const rows = sorted.map(u => {
        const b = ds.byAssignee[u.id] || { pending: [], overdue: [], blocked: [], completed: [], estimateMin: 0, score: 0 };
        const tone = b.score >= 80 ? 'danger' : b.score >= 50 ? 'warning' : 'success';
        const shift = Store.getUserShift(u.id, ds.todayIso);
        const expanded = !!ws.rowsExpanded[u.id];
        return `
          <tr class="team-row" data-user-id="${u.id}">
            <td class="team-row-toggle">
              <button class="team-row-expand" data-user-id="${u.id}" aria-expanded="${expanded ? 'true' : 'false'}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${escapeHtml(u.name)}">${expanded ? '▾' : '▸'}</button>
            </td>
            <td class="team-row-name">
              <div class="team-row-avatar" style="background:${u.color}">${getInitials(u.name)}</div>
              <div>
                <div class="team-row-member-name">${escapeHtml(u.name)}${u.id === currentUser.id ? ' <span class="team-you-tag">(You)</span>' : ''}</div>
                <div class="team-row-role"><span class="team-role-badge role-${u.role}">${getRoleLabel(u.role)}</span></div>
              </div>
            </td>
            <td>${shift ? `<span class="team-shift-chip" style="--chip-color:${shift.color}">${escapeHtml(shift.name)}</span>` : '<span style="color:var(--text-muted);">—</span>'}</td>
            <td>${b.pending.length}</td>
            <td style="color:${b.overdue.length > 0 ? 'var(--danger)' : 'inherit'}">${b.overdue.length}</td>
            <td style="color:${b.blocked.length > 0 ? 'var(--warning)' : 'inherit'}">${b.blocked.length}</td>
            <td>${Math.round(b.estimateMin / 60)}h</td>
            <td class="team-row-util">
              <div class="workload-bar">
                <div class="workload-bar-fill ${tone === 'danger' ? 'danger' : tone === 'warning' ? 'warning' : ''}" style="width:${b.score}%">${b.score >= 18 ? b.score + '%' : ''}</div>
              </div>
            </td>
            <td class="team-row-actions">
              <button class="btn btn-secondary btn-xs view-user-tasks-btn" data-user-id="${u.id}" aria-label="View tasks for ${escapeHtml(u.name)}">View</button>
              ${u.id !== currentUser.id ? `<button class="btn btn-secondary btn-xs delegate-btn" data-user-id="${u.id}">+ Delegate</button>` : ''}
              ${b.score >= 80 || b.overdue.length > 0 ? `<button class="btn btn-primary btn-xs rebalance-btn" data-user-id="${u.id}">⚖️</button>` : ''}
            </td>
          </tr>
          ${expanded ? `
            <tr class="team-row-expanded" data-user-id="${u.id}">
              <td colspan="9">
                <div class="team-row-expanded-body">
                  ${b.pending.length === 0 ? '<div class="team-empty-row">No pending tasks</div>' :
                    b.pending.slice().sort((a, c) => {
                      const ao = a.date && a.date < ds.todayIso ? 0 : 1;
                      const co = c.date && c.date < ds.todayIso ? 0 : 1;
                      if (ao !== co) return ao - co;
                      if (!a.date && !c.date) return 0;
                      if (!a.date) return 1;
                      if (!c.date) return -1;
                      return a.date.localeCompare(c.date);
                    }).map(t => this.renderTeamPreviewTask(t, ds.todayIso)).join('')}
                </div>
              </td>
            </tr>
          ` : ''}
        `;
      }).join('');

      wrap.innerHTML = `
        <table class="team-rows-table">
          <thead>
            <tr>
              <th></th>
              ${headerCell('name', 'Name')}
              <th>Shift</th>
              ${headerCell('active', 'Active')}
              ${headerCell('overdue', 'Overdue')}
              ${headerCell('blocked', 'Blocked')}
              <th>Estimate</th>
              ${headerCell('utilization', 'Utilization')}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    },

    // =================== TIMELINE MODE (member x day swim lanes) ===================
    renderTeamTimeline(ds) {
      const wrap = document.getElementById('teamTimelineWrapper');
      if (!wrap) return;
      if (ds.members.length === 0) { wrap.innerHTML = this.renderTeamEmptyState(); return; }

      const ws = State.teamWorkspace;
      const range = parseInt(ws.timelineRange, 10) || 14;
      const startDate = ws.timelineStart ? new Date(ws.timelineStart + 'T00:00:00') : new Date();
      startDate.setHours(0, 0, 0, 0);
      const days = [];
      for (let i = 0; i < range; i++) {
        const d = new Date(startDate); d.setDate(d.getDate() + i);
        days.push(d);
      }
      const iso = (d) => d.toISOString().split('T')[0];
      const todayIso = ds.todayIso;
      const rangeStartIso = iso(days[0]);
      const rangeEndIso = iso(days[days.length - 1]);

      // Precompute per-member-per-day task list (O(items)).
      const cellMap = Object.create(null); // key: userId|dateIso
      const memberIds = new Set(ds.members.map(m => m.id));
      const unscheduled = Object.create(null);
      for (const it of Store.items) {
        if (it.done || it.archived) continue;
        if (!it.assigneeId || !memberIds.has(it.assigneeId)) continue;
        if (!it.date) {
          if (!unscheduled[it.assigneeId]) unscheduled[it.assigneeId] = [];
          unscheduled[it.assigneeId].push(it);
          continue;
        }
        // Include overdue items in the "today" column of the timeline
        // so overloaded people's overdue work is visually loud.
        let key;
        if (it.date < rangeStartIso) key = `${it.assigneeId}|${rangeStartIso}|overdue`;
        else if (it.date > rangeEndIso) continue;
        else key = `${it.assigneeId}|${it.date}`;
        if (!cellMap[key]) cellMap[key] = [];
        cellMap[key].push(it);
      }

      const dayHeader = days.map(d => {
        const isToday = iso(d) === todayIso;
        const isWeekend = d.getDay() === 0 || d.getDay() === 6;
        return `<div class="team-timeline-day-header${isToday ? ' today' : ''}${isWeekend ? ' weekend' : ''}">
          <div class="team-timeline-day-name">${d.toLocaleDateString('en-US', { weekday: 'short' })}</div>
          <div class="team-timeline-day-num">${d.getDate()}</div>
        </div>`;
      }).join('');

      const rows = ds.members.map(u => {
        const b = ds.byAssignee[u.id] || {};
        const cells = days.map((d, idx) => {
          const dIso = iso(d);
          const normal = cellMap[`${u.id}|${dIso}`] || [];
          const overdueHere = idx === 0 ? (cellMap[`${u.id}|${dIso}|overdue`] || []) : [];
          const all = overdueHere.concat(normal);
          const loadClass = all.length >= 5 ? 'load-heavy' : all.length >= 3 ? 'load-medium' : all.length > 0 ? 'load-light' : '';
          const pills = all.map(t => {
            const isOverdue = t.date && t.date < todayIso;
            const blocked = t.status === 'blocked';
            return `<div class="team-timeline-pill priority-${t.priority}${isOverdue ? ' overdue' : ''}${blocked ? ' blocked' : ''}" draggable="true" data-task-id="${t.id}" title="${escapeHtml(t.text)}${isOverdue ? ' (overdue)' : ''}">
              <span class="team-timeline-pill-text">${escapeHtml(t.text)}</span>
            </div>`;
          }).join('');
          return `<div class="team-timeline-cell ${loadClass} team-timeline-drop" data-user-id="${u.id}" data-date="${dIso}">
            ${pills}
          </div>`;
        }).join('');
        const unsched = unscheduled[u.id] || [];
        const unschedCell = `<div class="team-timeline-cell team-timeline-cell-unsched team-timeline-drop" data-user-id="${u.id}" data-date="">
          ${unsched.slice(0, 10).map(t => `<div class="team-timeline-pill priority-${t.priority}" draggable="true" data-task-id="${t.id}" title="${escapeHtml(t.text)} (no date)">
            <span class="team-timeline-pill-text">${escapeHtml(t.text)}</span>
          </div>`).join('')}
          ${unsched.length > 10 ? `<div class="team-timeline-more">+${unsched.length - 10} more</div>` : ''}
        </div>`;
        const tone = b.score >= 80 ? 'danger' : b.score >= 50 ? 'warning' : 'success';
        return `<div class="team-timeline-row" data-user-id="${u.id}">
          <div class="team-timeline-label">
            <div class="team-row-avatar" style="background:${u.color}">${getInitials(u.name)}</div>
            <div class="team-timeline-label-body">
              <div class="team-timeline-label-name">${escapeHtml(u.name)}</div>
              <div class="team-timeline-label-score tone-${tone}">${b.score || 0}% util</div>
            </div>
          </div>
          ${unschedCell}
          <div class="team-timeline-cells">${cells}</div>
        </div>`;
      }).join('');

      // Month/year label + nav.
      const startLabel = days[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const endLabel = days[days.length - 1].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

      wrap.innerHTML = `
        <div class="team-timeline-nav">
          <button class="btn btn-secondary btn-xs" id="teamTimelinePrevBtn" title="Previous period">◂</button>
          <button class="btn btn-secondary btn-xs" id="teamTimelineTodayBtn" title="Jump to today">Today</button>
          <button class="btn btn-secondary btn-xs" id="teamTimelineNextBtn" title="Next period">▸</button>
          <div class="team-timeline-range-label">${startLabel} – ${endLabel}</div>
          <div class="team-timeline-legend" aria-hidden="true">
            <span class="swatch load-light"></span> Light
            <span class="swatch load-medium"></span> Medium
            <span class="swatch load-heavy"></span> Heavy
          </div>
        </div>
        <div class="team-timeline-scroll">
          <div class="team-timeline-grid" style="--tl-cols:${range}">
            <div class="team-timeline-header-row">
              <div class="team-timeline-corner">Member</div>
              <div class="team-timeline-corner team-timeline-corner-unsched">Unscheduled</div>
              <div class="team-timeline-days">${dayHeader}</div>
            </div>
            ${rows}
          </div>
        </div>
      `;
    },

    // =================== MATRIX MODE (member x project heatmap) ===================
    renderTeamMatrix(ds) {
      const wrap = document.getElementById('teamMatrixWrapper');
      if (!wrap) return;
      if (ds.members.length === 0) { wrap.innerHTML = this.renderTeamEmptyState(); return; }

      const currentUser = Store.getCurrentUser();
      const projects = Store.getVisibleProjects(currentUser.id) || [];

      // Precompute per-(member,project) active counts in one pass.
      const matrix = Object.create(null);
      const projectCount = Object.create(null); // unique assignees per project
      const memberSeenProjects = Object.create(null);
      for (const it of Store.items) {
        if (it.done || it.archived) continue;
        if (!it.assigneeId || !it.pid) continue;
        const key = it.assigneeId + '|' + it.pid;
        if (!matrix[key]) matrix[key] = { active: 0, overdue: 0 };
        matrix[key].active++;
        if (it.date && it.date < ds.todayIso) matrix[key].overdue++;
        if (!projectCount[it.pid]) projectCount[it.pid] = new Set();
        projectCount[it.pid].add(it.assigneeId);
        if (!memberSeenProjects[it.assigneeId]) memberSeenProjects[it.assigneeId] = new Set();
        memberSeenProjects[it.assigneeId].add(it.pid);
      }

      // Max for heat normalization.
      let maxActive = 1;
      for (const k in matrix) if (matrix[k].active > maxActive) maxActive = matrix[k].active;

      const projCols = projects.map(p => {
        const solo = (projectCount[p.id]?.size || 0) === 1;
        return `<th class="team-matrix-col" title="${escapeHtml(p.name)}">
          <div class="team-matrix-col-inner">
            <span>${p.icon || ''}</span>
            <span class="team-matrix-col-name">${escapeHtml(p.name)}</span>
            ${solo ? '<span class="team-matrix-solo-flag" title="Only one assignee on this project — single point of failure">⚠</span>' : ''}
          </div>
        </th>`;
      }).join('');

      const rows = ds.members.map(u => {
        const b = ds.byAssignee[u.id] || {};
        const cells = projects.map(p => {
          const cell = matrix[u.id + '|' + p.id] || { active: 0, overdue: 0 };
          if (cell.active === 0) {
            return `<td class="team-matrix-cell empty" data-user-id="${u.id}" data-project-id="${p.id}">·</td>`;
          }
          const intensity = Math.min(1, cell.active / maxActive);
          const bg = hexToRgba(p.color || '#6366f1', 0.15 + intensity * 0.55);
          return `<td class="team-matrix-cell ${cell.overdue > 0 ? 'has-overdue' : ''}" data-user-id="${u.id}" data-project-id="${p.id}" style="background:${bg};" title="${cell.active} active${cell.overdue ? ', ' + cell.overdue + ' overdue' : ''} on ${escapeHtml(p.name)}">
            <div class="team-matrix-cell-count">${cell.active}</div>
            ${cell.overdue > 0 ? `<div class="team-matrix-cell-over">${cell.overdue}⚠</div>` : ''}
          </td>`;
        }).join('');
        return `<tr class="team-matrix-row">
          <td class="team-matrix-member">
            <div class="team-row-avatar" style="background:${u.color}">${getInitials(u.name)}</div>
            <div>
              <div class="team-row-member-name">${escapeHtml(u.name)}</div>
              <div class="team-row-role"><span class="team-role-badge role-${u.role}">${getRoleLabel(u.role)}</span></div>
            </div>
          </td>
          ${cells}
          <td class="team-matrix-total">${b.pending?.length || 0}</td>
        </tr>`;
      }).join('');

      wrap.innerHTML = `
        <div class="team-matrix-scroll">
          <table class="team-matrix-table">
            <thead>
              <tr>
                <th class="team-matrix-corner">Member ↓ / Project →</th>
                ${projCols}
                <th class="team-matrix-total-col">Total</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="team-matrix-legend" aria-hidden="true">
          Heat: fewer → more active tasks per cell. <span class="swatch">⚠</span> overdue present. Click a cell to drill into that member × project.
        </div>
      `;
    },

    renderScheduleView(container, items) {
      const start = Store.settings.startHour;
      const end = Store.settings.endHour;
      let html = '<div class="schedule-grid">';

      const allDay = items.filter(i => !i.time);
      html += `<div class="time-label">All Day</div><div class="time-slot">`;
      allDay.forEach(item => html += this.createScheduleSlot(item));
      html += `</div>`;

      for (let h = start; h <= end; h++) {
        const hour = String(h).padStart(2, '0');
        const slot = items.filter(i => i.time && i.time.startsWith(`${hour}:`));
        html += `<div class="time-label">${hour}:00</div><div class="time-slot time-slot-drop" data-hour="${h}">${slot.map(i => this.createScheduleSlot(i)).join('')}</div>`;
      }
      html += '</div>';
      container.innerHTML = html;
    },

    createScheduleSlot(item) {
      const proj = item.pid ? Store.getProject(item.pid) : null;
      const assignee = item.assigneeId ? Store.getUser(item.assigneeId) : null;
      const bg = proj ? hexToRgba(proj.color, 0.2) : 'var(--bg-hover)';
      const eventClass = item.type === 'event' ? 'type-event' : 'type-task';
      const checkbox = item.type === 'task' ? `<div class="task-checkbox" data-id="${item.id}" style="width:16px;height:16px;"></div>` : '';
      const assigneeAvatar = assignee ? `<span class="assignee-avatar" style="background:${assignee.color};width:18px;height:18px;font-size:0.5rem;">${getInitials(assignee.name)}</span>` : '';

      return `<div class="schedule-item ${eventClass}" style="background:${bg};" data-id="${item.id}" draggable="true">
        ${checkbox} ${assigneeAvatar}
        <span style="flex:1;">${escapeHtml(item.text)}</span>
        <span style="font-size:0.7rem;opacity:0.7;">${item.time || ''}</span>
      </div>`;
    },

    renderBoardView(container, items) {
      const today = new Date();
      const day = today.getDay(), diff = today.getDate() - day + (day === 0 ? -6 : 1);
      const startOfWeek = new Date(today.setDate(diff));
      let html = '<div class="board-container">';

      for (let i = 0; i < 7; i++) {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        const dStr = d.toISOString().split('T')[0];
        const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
        const colItems = items.filter(item => item.date === dStr);
        const isToday = dStr === getToday();

        html += `
          <div class="board-column ${isToday ? 'today' : ''}" data-date="${dStr}">
            <div class="board-header">
              <div>${dayName}</div>
              <div class="board-header-date">${d.getDate()}</div>
            </div>
            ${colItems.map(item => this.createBoardCard(item)).join('')}
          </div>`;
      }
      html += '</div>';

      const backlog = items.filter(i => !i.date);
      if (backlog.length > 0) {
        html += `
          <div class="board-backlog">
            <div class="board-backlog-title">
              <span>📥 Backlog (Unscheduled)</span>
              <span style="color:var(--text-muted);font-weight:normal;">${backlog.length} items</span>
            </div>
            <div class="board-backlog-grid" data-date="">
              ${backlog.map(i => this.createBoardCard(i)).join('')}
            </div>
          </div>`;
      }

      container.innerHTML = html;
    },

    createBoardCard(item) {
      const proj = item.pid ? Store.getProject(item.pid) : null;
      const assignee = item.assigneeId ? Store.getUser(item.assigneeId) : null;
      const eventClass = item.type === 'event' ? 'type-event' : 'type-task';
      const check = item.type === 'task' ? `<div class="task-checkbox" data-id="${item.id}" style="width:14px;height:14px;"></div>` : '';
      // Board cards also get the priority stripe so they're scannable.
      const prioPalette = { urgent: '#ec4899', high: '#ef4444', medium: '#f59e0b', low: '#10b981' };
      const prioHex = prioPalette[item.priority] || '#6b7280';

      return `
        <div class="board-card priority-${item.priority || 'medium'} ${eventClass}" data-id="${item.id}" draggable="true" style="border-left: 3px solid ${prioHex};">
          <div class="board-card-text">${escapeHtml(item.text)}</div>
          <div class="board-card-meta">
            ${check}
            ${proj ? `<span style="font-size:0.65rem;">${proj.icon}</span>` : ''}
            ${assignee ? `<span class="assignee-avatar" style="background:${assignee.color};width:16px;height:16px;font-size:0.5rem;">${getInitials(assignee.name)}</span>` : ''}
            ${item.time ? `<span style="font-size:0.65rem;margin-left:auto;">🕐 ${item.time}</span>` : ''}
          </div>
        </div>`;
    },

    renderCalendarView(container, items) {
      const todayStr = getToday();
      const [ty, tm] = todayStr.split('-');

      // Use State.calendarMonth if set; otherwise the current month.
      const cm = State.calendarMonth || { year: parseInt(ty, 10), month: parseInt(tm, 10) };
      const y = cm.year;
      const m = cm.month; // 1-12
      const mPad = String(m).padStart(2, '0');
      const daysInMonth = new Date(y, m, 0).getDate();
      const firstDay = new Date(y, m - 1, 1).getDay();
      const monthName = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

      // Index items by date once (avoid filtering items[] once per day cell).
      const itemsByDate = Object.create(null);
      for (const it of items) {
        if (!it.date) continue;
        (itemsByDate[it.date] ||= []).push(it);
      }

      let html = `
        <div class="calendar-nav">
          <button class="btn btn-secondary btn-xs" data-action="calendar-prev" title="Previous month">‹</button>
          <div class="calendar-nav-title">${monthName}</div>
          <button class="btn btn-secondary btn-xs" data-action="calendar-today" title="Jump to today">Today</button>
          <button class="btn btn-secondary btn-xs" data-action="calendar-next" title="Next month">›</button>
        </div>
        <div class="calendar-grid">`;
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach(d => html += `<div class="calendar-header-cell">${d}</div>`);

      for (let i = 0; i < firstDay; i++) html += `<div class="calendar-cell" style="background:var(--bg-card)"></div>`;

      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${y}-${mPad}-${String(d).padStart(2, '0')}`;
        const dayItems = itemsByDate[dateStr] || [];

        html += `
          <div class="calendar-cell ${dateStr === todayStr ? 'today' : ''}" data-date="${dateStr}">
            <div class="calendar-date">${d}</div>
            ${dayItems.slice(0, 3).map(i => {
              const cls = i.type === 'event' ? 'type-event' : 'type-task';
              const check = i.type === 'task' ? `<span class="cal-check" data-id="${i.id}"></span>` : '';
              return `<div class="calendar-item ${cls}" data-id="${i.id}">${check}<span class="cal-text">${escapeHtml(i.text)}</span></div>`;
            }).join('')}
            ${dayItems.length > 3 ? `<div style="font-size:0.6rem;color:var(--text-muted);">+${dayItems.length - 3} more</div>` : ''}
          </div>`;
      }

      html += '</div>';
      container.innerHTML = html;
    },

    // New feature rendering functions
    renderNotifications() {
      const currentUser = Store.getCurrentUser();
      const notifications = Store.notifications.filter(n => n.userId === currentUser.id).sort((a, b) => b.createdAt - a.createdAt);
      const unread = notifications.filter(n => !n.read).length;

      const badge = document.getElementById('notificationBadge');
      if (badge) {
        if (unread > 0) {
          badge.textContent = unread > 99 ? '99+' : unread;
          badge.style.display = 'block';
        } else {
          badge.style.display = 'none';
        }
      }

      const container = document.getElementById('notificationList');
      if (!container) return;

      if (notifications.length === 0) {
        container.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted);">No notifications</div>';
        return;
      }

      container.innerHTML = notifications.map(n => {
        const item = Store.items.find(i => i.id === n.itemId);
        const timeAgo = this.formatTimeAgo(n.createdAt);
        return `
          <div class="notification-item ${n.type} ${n.read ? '' : 'unread'}" data-id="${n.id}" data-item-id="${n.itemId}">
            <div class="notification-item-message">${escapeHtml(n.message)}</div>
            <div class="notification-item-time">${timeAgo}</div>
          </div>
        `;
      }).join('');
    },

    renderTaskDetailPanel(itemId) {
      const item = Store.items.find(i => i.id === parseInt(itemId, 10));
      if (!item) return;

      const panel = document.getElementById('taskDetailPanel');
      const title = document.getElementById('taskDetailTitle');
      const content = document.getElementById('taskDetailTabContent');

      if (title) title.textContent = item.text;
      if (panel) panel.classList.add('visible');

      // Set active tab
      const activeTab = document.querySelector('.task-detail-tab.active');
      const tabName = activeTab ? activeTab.dataset.tab : 'comments';
      this.renderTaskDetailTab(item, tabName);
    },

    renderTaskDetailTab(item, tabName) {
      const content = document.getElementById('taskDetailTabContent');
      if (!content) return;

      switch (tabName) {
        case 'comments':
          this.renderCommentsTab(item);
          break;
        case 'activity':
          this.renderActivityTab(item);
          break;
        case 'timeline':
          this.renderDelegationTimeline(item.id);
          break;
        case 'dependencies':
          this.renderDependenciesTab(item);
          break;
        case 'attachments':
          this.renderAttachmentsTab(item);
          break;
        case 'time':
          this.renderTimeTab(item);
          break;
      }
    },

    renderCommentsTab(item) {
      const comments = Store.getComments(item.id);
      const currentUser = Store.getCurrentUser();
      const content = document.getElementById('taskDetailTabContent');

      let html = comments.map(c => {
        const user = Store.getUser(c.userId);
        const timeAgo = this.formatTimeAgo(c.createdAt);
        return `
          <div class="comment-item">
            <div class="comment-header">
              <span class="assignee-avatar" style="background:${user?.color || '#6366f1'};width:24px;height:24px;font-size:0.7rem;">${getInitials(user?.name || '?')}</span>
              <span class="comment-author">${escapeHtml(user?.name || 'Unknown')}</span>
              <span class="comment-time">${timeAgo}</span>
            </div>
            <div class="comment-text">${escapeHtml(c.text)}</div>
          </div>
        `;
      }).join('');

      html += `
        <div class="comment-input">
          <input type="text" id="newCommentInput" placeholder="Add a comment...">
          <button class="btn btn-primary btn-sm" id="addCommentBtn" data-item-id="${item.id}">Post</button>
        </div>
      `;

      content.innerHTML = html;
    },

    renderActivityTab(item) {
      const activities = Store.getActivities(item.id);
      const content = document.getElementById('taskDetailTabContent');

      if (activities.length === 0) {
        content.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted);">No activity yet</div>';
        return;
      }

      content.innerHTML = activities.map(a => {
        const user = Store.getUser(a.userId);
        const timeAgo = this.formatTimeAgo(a.createdAt);
        return `
          <div class="activity-item">
            <div class="activity-header">
              <span class="assignee-avatar" style="background:${user?.color || '#6366f1'};width:20px;height:20px;font-size:0.6rem;">${getInitials(user?.name || '?')}</span>
              <span class="activity-action">${escapeHtml(user?.name || 'Unknown')} ${escapeHtml(a.action)}</span>
              <span class="activity-time">${timeAgo}</span>
            </div>
            <div style="font-size:0.8rem;color:var(--text-sub);margin-left:28px;">${escapeHtml(a.details || '')}</div>
          </div>
        `;
      }).join('');
    },

    renderDependenciesTab(item) {
      const content = document.getElementById('taskDetailTabContent');
      const dependsOn = (item.dependsOn || []).map(id => Store.items.find(i => i.id === id)).filter(Boolean);
      const blockedTasks = Store.getBlockedTasks(item.id);
      const canStart = Store.canStartTask(item.id);

      let html = '<div style="display:grid;gap:16px;">';

      html += `
        <div>
          <h4 style="font-size:0.9rem;margin-bottom:8px;">Depends On (${dependsOn.length})</h4>
          ${dependsOn.length === 0 ? '<div style="color:var(--text-muted);font-size:0.85rem;">No dependencies</div>' : ''}
          ${dependsOn.map(dep => `
            <div style="padding:8px;background:var(--bg-hover);border-radius:6px;margin-bottom:6px;display:flex;align-items:center;gap:8px;">
              <div class="task-checkbox" style="width:16px;height:16px;">${dep.done ? '✓' : ''}</div>
              <span style="flex:1;">${escapeHtml(dep.text)}</span>
              <span class="status-badge status-${dep.status || 'todo'}">${dep.done ? 'Done' : (dep.status || 'Todo')}</span>
            </div>
          `).join('')}
          ${!canStart && dependsOn.length > 0 ? '<div style="color:var(--danger);font-size:0.85rem;margin-top:8px;">⚠️ Cannot start until dependencies are complete</div>' : ''}
        </div>
      `;

      html += `
        <div>
          <h4 style="font-size:0.9rem;margin-bottom:8px;">Blocks (${blockedTasks.length})</h4>
          ${blockedTasks.length === 0 ? '<div style="color:var(--text-muted);font-size:0.85rem;">No tasks blocked by this</div>' : ''}
          ${blockedTasks.map(blocked => `
            <div style="padding:8px;background:var(--bg-hover);border-radius:6px;margin-bottom:6px;display:flex;align-items:center;gap:8px;">
              <div class="task-checkbox" style="width:16px;height:16px;">${blocked.done ? '✓' : ''}</div>
              <span style="flex:1;">${escapeHtml(blocked.text)}</span>
              <span class="status-badge status-${blocked.status || 'todo'}">${blocked.done ? 'Done' : (blocked.status || 'Todo')}</span>
            </div>
          `).join('')}
        </div>
      `;

      html += '</div>';
      content.innerHTML = html;
    },

    renderAttachmentsTab(item) {
      const attachments = item.attachments || [];
      const content = document.getElementById('taskDetailTabContent');

      let html = `
        <div style="margin-bottom:16px;">
          <input type="file" id="attachmentFileInput" multiple style="display:none;">
          <button class="btn btn-primary btn-sm" id="addAttachmentBtn" data-item-id="${item.id}">+ Add Attachment</button>
        </div>
      `;

      if (attachments.length === 0) {
        html += '<div style="padding:40px;text-align:center;color:var(--text-muted);">No attachments</div>';
      } else {
        html += attachments.map((att, idx) => `
          <div class="attachment-item">
            <span class="attachment-icon">📎</span>
            <span class="attachment-name">${escapeHtml(att.name || 'File ' + (idx + 1))}</span>
            <span class="attachment-size">${this.formatFileSize(att.size || 0)}</span>
            <a href="${att.url || '#'}" target="_blank" class="task-btn" style="padding:4px 8px;">Open</a>
            <button class="attachment-remove" data-item-id="${item.id}" data-attachment-idx="${idx}">✕</button>
          </div>
        `).join('');
      }

      content.innerHTML = html;
    },

    renderTimeTab(item) {
      const content = document.getElementById('taskDetailTabContent');
      const estimate = item.timeEstimate || 0;
      const spent = item.timeSpent || 0;
      const progress = estimate > 0 ? Math.min(100, (spent / estimate) * 100) : 0;

      content.innerHTML = `
        <div style="display:grid;gap:20px;">
          <div>
            <label style="display:block;margin-bottom:8px;font-weight:600;">Time Estimate (minutes)</label>
            <input type="number" id="timeEstimateInput" value="${estimate}" min="0" class="input-select" style="width:150px;">
            <button class="btn btn-primary btn-sm" id="saveTimeEstimateBtn" data-item-id="${item.id}" style="margin-left:8px;">Save</button>
          </div>
          <div>
            <label style="display:block;margin-bottom:8px;font-weight:600;">Time Spent (minutes)</label>
            <input type="number" id="timeSpentInput" value="${spent}" min="0" class="input-select" style="width:150px;">
            <button class="btn btn-primary btn-sm" id="saveTimeSpentBtn" data-item-id="${item.id}" style="margin-left:8px;">Save</button>
          </div>
          ${estimate > 0 ? `
            <div>
              <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                <span>Progress</span>
                <span>${spent} / ${estimate} minutes (${Math.round(progress)}%)</span>
              </div>
              <div class="time-progress" style="width:100%;height:8px;">
                <div class="time-progress-bar" style="width:${progress}%;"></div>
              </div>
            </div>
          ` : ''}
        </div>
      `;
    },

    renderTemplates() {
      const templates = Store.templates;
      ['inputTemplate', 'projectInputTemplate'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.innerHTML = '<option value="">📋 From Template</option>' +
            templates.map(t => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');
        }
      });
    },

    renderWorkloadChart() {
      const canvas = document.getElementById('workloadChart');
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      const currentUser = Store.getCurrentUser();
      let users = [];

      if (getRoleLevel(currentUser.role) >= 3) {
        users = Store.users;
      } else {
        users = [currentUser, ...Store.getSubordinates(currentUser.id)];
      }

      const data = users.map(u => ({
        name: u.name,
        estimate: Store.getTotalTimeEstimate(u.id),
        spent: Store.getTotalTimeSpent(u.id),
        pending: Store.items.filter(i => i.assigneeId === u.id && !i.done && !i.archived).length
      }));

      // Simple bar chart rendering
      const width = canvas.width;
      const height = canvas.height;
      const padding = 40;
      const chartWidth = width - padding * 2;
      const chartHeight = height - padding * 2;
      const barWidth = chartWidth / data.length * 0.8;
      const maxEstimate = Math.max(...data.map(d => d.estimate), 1);

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = 'var(--text-main)';
      ctx.font = '12px DM Sans';

      data.forEach((d, i) => {
        const x = padding + i * (chartWidth / data.length) + (chartWidth / data.length - barWidth) / 2;
        const estimateHeight = (d.estimate / maxEstimate) * chartHeight;
        const spentHeight = (d.spent / maxEstimate) * chartHeight;

        // Estimate bar (lighter)
        ctx.fillStyle = 'rgba(99, 102, 241, 0.3)';
        ctx.fillRect(x, padding + chartHeight - estimateHeight, barWidth, estimateHeight);

        // Spent bar (darker)
        ctx.fillStyle = 'var(--accent)';
        ctx.fillRect(x, padding + chartHeight - spentHeight, barWidth, spentHeight);

        // Label
        ctx.fillStyle = 'var(--text-main)';
        ctx.save();
        ctx.translate(x + barWidth / 2, height - 10);
        ctx.rotate(-Math.PI / 4);
        ctx.fillText(d.name.substring(0, 8), 0, 0);
        ctx.restore();

        // Value labels
        ctx.fillStyle = 'var(--text-sub)';
        ctx.fillText(`${d.pending} tasks`, x, padding + chartHeight + 20);
      });
    },

    formatTimeAgo(timestamp) {
      const seconds = Math.floor((Date.now() - timestamp) / 1000);
      if (seconds < 60) return 'just now';
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return `${minutes}m ago`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours}h ago`;
      const days = Math.floor(hours / 24);
      return `${days}d ago`;
    },

    formatFileSize(bytes) {
      if (bytes === 0) return '0 B';
      const k = 1024;
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    },

    renderAdvancedSearchSelects() {
      const currentUser = Store.getCurrentUser();
      const delegable = Store.getDelegableUsers(currentUser.id);
      const allUsers = Store.users;
      const visibleProjects = Store.getVisibleProjects(currentUser.id);

      // Assignee options
      document.getElementById('advSearchAssignee').innerHTML = `
        <option value="">Any Team Member</option>
        ${delegable.map(u => `<option value="${u.id}">${escapeHtml(u.name)}</option>`).join('')}
      `;

      // Creator options
      document.getElementById('advSearchCreator').innerHTML = `
        <option value="">Anyone</option>
        ${allUsers.map(u => `<option value="${u.id}">${escapeHtml(u.name)}</option>`).join('')}
      `;

      // Project options
      document.getElementById('advSearchProject').innerHTML = `
        <option value="">All Projects</option>
        ${visibleProjects.map(p => `<option value="${p.id}">${p.icon} ${escapeHtml(p.name)}</option>`).join('')}
      `;
    },

    // NOTE: `renderSavedFilters` moved below (the old duplicate here was shadowed
    // by a later definition in the same object literal; merged into one). See usage near the
    // Saved Filters modal binding.

    // Delegation rendering functions
    renderDelegationsSidebar() {
      const currentUser = Store.getCurrentUser();
      const delegatedByMe = Store.getDelegatedByMe(currentUser.id);
      const delegatedToMe = Store.getDelegatedToMe(currentUser.id);

      // Update counts
      document.getElementById('count-delegated-outgoing').textContent = delegatedByMe.filter(i => !i.done).length;
      document.getElementById('count-delegated-incoming').textContent = delegatedToMe.filter(i => !i.done).length;

      // Calculate alerts
      const today = getToday();
      const threeDays = new Date();
      threeDays.setDate(threeDays.getDate() + 3);
      const threeDaysStr = threeDays.toISOString().split('T')[0];

      const outgoingOverdue = delegatedByMe.filter(i => !i.done && i.date && i.date < today).length;
      const outgoingSoon = delegatedByMe.filter(i => !i.done && i.date && i.date >= today && i.date <= threeDaysStr).length;
      const incomingOverdue = delegatedToMe.filter(i => !i.done && i.date && i.date < today).length;
      const incomingSoon = delegatedToMe.filter(i => !i.done && i.date && i.date >= today && i.date <= threeDaysStr).length;

      // Show/hide badges
      document.getElementById('delegated-outgoing-overdue').style.display = outgoingOverdue > 0 ? 'inline-block' : 'none';
      document.getElementById('delegated-outgoing-soon').style.display = outgoingSoon > 0 ? 'inline-block' : 'none';
      document.getElementById('delegated-incoming-overdue').style.display = incomingOverdue > 0 ? 'inline-block' : 'none';
      document.getElementById('delegated-incoming-soon').style.display = incomingSoon > 0 ? 'inline-block' : 'none';

      // No longer showing individual people in sidebar - removed the grouped view

      // Show/hide delegations section based on role
      const hasDelegations = delegatedByMe.length > 0 || delegatedToMe.length > 0;
      const canSeeDelegations = getRoleLevel(currentUser.role) >= 2 || hasDelegations;
      document.getElementById('delegationsSection').classList.toggle('hidden', !canSeeDelegations);
    },

    renderDelegationMetrics() {
      const currentUser = Store.getCurrentUser();
      const metrics = Store.getDelegationMetrics(currentUser.id);

      document.getElementById('metricTotalDelegated').textContent = metrics.total;
      document.getElementById('metricCompleted').textContent = metrics.completed;
      document.getElementById('metricInProgress').textContent = metrics.inProgress;
      document.getElementById('metricOverdue').textContent = metrics.overdue;
      document.getElementById('metricCompletionRate').textContent = metrics.completionRate + '%';
      document.getElementById('metricAvgTime').textContent = metrics.avgTime + ' days';
    },

    renderDelegationTable(filter) {
      const currentUser = Store.getCurrentUser();
      const today = getToday();
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().split('T')[0];
      const threeDays = new Date();
      threeDays.setDate(threeDays.getDate() + 3);
      const threeDaysStr = threeDays.toISOString().split('T')[0];

      let items;
      if (filter === 'incoming') {
        items = Store.getDelegatedToMe(currentUser.id);
      } else {
        items = Store.getDelegatedByMe(currentUser.id);
        
        // Apply sub-filter for outgoing delegations.
        // ------------------------------------------------------------
        //   all          → every delegation I've sent
        //   pending      → the assignee hasn't started yet (todo)
        //   in-progress  → assignee is actively working on it
        //   week         → due in the next 7 days and not done
        //   overdue      → past their due date and not done
        // ------------------------------------------------------------
        const subFilter = State.delegationSubFilter;
        const weekEnd = getWeekEnd();
        if (subFilter === 'pending') {
          items = items.filter(i => !i.done && (!i.status || i.status === 'todo'));
        } else if (subFilter === 'in-progress') {
          items = items.filter(i => !i.done && (i.status === 'in-progress' || i.status === 'in-review' || i.status === 'testing'));
        } else if (subFilter === 'week') {
          items = items.filter(i => !i.done && i.date && i.date >= today && i.date <= weekEnd);
        } else if (subFilter === 'overdue') {
          items = items.filter(i => !i.done && i.date && i.date < today);
        }
        // 'all' shows everything (no additional filtering)
        
        // Apply sorting for outgoing delegations
        const sortBy = State.delegationSortBy;
        if (sortBy === 'recent') {
          items.sort((a, b) => b.createdAt - a.createdAt);
        } else if (sortBy === 'people') {
          items.sort((a, b) => {
            const userA = Store.getUser(a.assigneeId);
            const userB = Store.getUser(b.assigneeId);
            return (userA?.name || '').localeCompare(userB?.name || '');
          });
        } else if (sortBy === 'due-date') {
          items.sort((a, b) => {
            if (!a.date && !b.date) return 0;
            if (!a.date) return 1;
            if (!b.date) return -1;
            return a.date.localeCompare(b.date);
          });
        } else if (sortBy === 'priority') {
          const priorityOrder = { high: 0, medium: 1, low: 2 };
          items.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
        }
      }

      const tbody = document.getElementById('delegationTableBody');
      if (!tbody) return;

      if (items.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" style="text-align:center;padding:40px;color:var(--text-muted);">
              No ${filter === 'incoming' ? 'incoming' : 'outgoing'} delegations
            </td>
          </tr>
        `;
        return;
      }

      // For incoming delegations, group by project and user
      if (filter === 'incoming') {
        this.renderIncomingDelegationsGrouped(items, today, threeDaysStr);
        return;
      }

      tbody.innerHTML = items.map(item => {
        // Ensure IDs are strings for lookup (user IDs are strings like 'u1', 'u2')
        const assigneeId = item.assigneeId ? String(item.assigneeId) : null;
        const creatorId = item.createdById ? String(item.createdById) : null;
        
        const assignee = assigneeId ? Store.getUser(assigneeId) : null;
        const creator = creatorId ? Store.getUser(creatorId) : null;
        const person = filter === 'incoming' ? creator : assignee;
        const status = item.status || (item.done ? 'done' : 'todo');
        
        // Status icon
        let statusIcon = '🟢';
        let statusText = 'On Track';
        if (item.done) {
          statusIcon = '✅';
          statusText = 'Done';
        } else if (item.date && item.date < today) {
          statusIcon = '🔴';
          statusText = 'Overdue';
        } else if (status === 'in-progress' || status === 'in-review' || status === 'testing') {
          statusIcon = '🟡';
          statusText = 'In Progress';
        } else if (item.date && item.date <= threeDaysStr) {
          statusIcon = '⏰';
          statusText = 'Due Soon';
        }

        // Progress calculation
        const timeEstimate = item.timeEstimate || 0;
        const timeSpent = item.timeSpent || 0;
        let progress = 0;
        if (item.done) {
          progress = 100;
        } else if (timeEstimate > 0) {
          progress = Math.min(100, Math.round((timeSpent / timeEstimate) * 100));
        } else {
          // Estimate based on status
          const statusProgress = {
            'todo': 0,
            'in-progress': 50,
            'in-review': 75,
            'testing': 90,
            'blocked': 25,
            'done': 100
          };
          progress = statusProgress[status] || 0;
        }

        const progressClass = progress >= 100 ? 'success' : progress >= 50 ? '' : progress >= 25 ? 'warning' : 'danger';

        // Last updated
        const lastActivity = Store.getActivities(item.id).sort((a, b) => b.createdAt - a.createdAt)[0];
        const lastUpdated = lastActivity 
          ? this.formatTimeAgo(lastActivity.createdAt)
          : this.formatTimeAgo(item.createdAt);

        // Due date formatting
        let dueDateText = 'No due date';
        if (item.date) {
          const dueDate = new Date(item.date + 'T00:00:00');
          const diffDays = Math.ceil((dueDate - new Date(today + 'T00:00:00')) / (1000 * 60 * 60 * 24));
          if (diffDays < 0) {
            dueDateText = `${Math.abs(diffDays)}d overdue`;
          } else if (diffDays === 0) {
            dueDateText = 'Today';
          } else if (diffDays === 1) {
            dueDateText = 'Tomorrow';
          } else {
            dueDateText = `${diffDays}d`;
          }
        }

        // Priority color
        const priorityColors = {
          high: '#ef4444',
          medium: '#f59e0b',
          low: '#10b981'
        };
        const priorityColor = priorityColors[item.priority] || '#6b7280';
        const priorityBorder = `border-left: 3px solid ${priorityColor};`;

        // Additional properties
        const timeEstimateDisplay = item.timeEstimate ? `⏱️ ${item.timeEstimate}m` : '';
        const timeSpentDisplay = item.timeSpent ? ` / ${item.timeSpent}m spent` : '';
        const timeDisplay = timeEstimateDisplay ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">${timeEstimateDisplay}${timeSpentDisplay}</div>` : '';
        const typeDisplay = item.type === 'event' ? '<span style="font-size:0.7rem;color:var(--text-muted);">📅 Event</span>' : '';
        const attachmentsCount = (item.attachments || []).length;
        const attachmentsDisplay = attachmentsCount > 0 ? `<span style="font-size:0.7rem;color:var(--text-muted);">📎 ${attachmentsCount}</span>` : '';

        return `
          <tr style="${priorityBorder}">
            <td>
              <div style="font-weight:500;">${escapeHtml(item.text)}</div>
              ${item.pid ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">${Store.getProject(item.pid)?.icon || ''} ${escapeHtml(Store.getProject(item.pid)?.name || '')}</div>` : ''}
              ${timeDisplay}
              <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;">
                ${typeDisplay}
                ${attachmentsDisplay}
                <span style="font-size:0.7rem;padding:2px 6px;border-radius:4px;background:${priorityColor}20;color:${priorityColor};font-weight:600;">${item.priority}</span>
              </div>
            </td>
            <td>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="assignee-avatar" style="background:${person?.color || '#6366f1'};width:24px;height:24px;font-size:0.7rem;">${getInitials(person?.name || '?')}</span>
                <span>${escapeHtml(person?.name || 'Unknown')}</span>
              </div>
            </td>
            <td>
              <span style="color:${item.date && item.date < today && !item.done ? 'var(--danger)' : 'var(--text-sub)'};">${dueDateText}</span>
              ${item.time ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">🕐 ${item.time}</div>` : ''}
            </td>
            <td>
              <span class="delegation-status-icon">
                ${statusIcon} ${statusText}
              </span>
            </td>
            <td>
              <div style="display:flex;align-items:center;gap:8px;">
                <div class="delegation-progress-bar">
                  <div class="delegation-progress-fill ${progressClass}" style="width:${progress}%"></div>
                </div>
                <span style="font-size:0.8rem;color:var(--text-sub);">${progress}%</span>
              </div>
            </td>
            <td style="font-size:0.85rem;color:var(--text-sub);">${lastUpdated}</td>
            <td>
              <div style="display:flex;gap:6px;">
                <button class="task-btn" data-id="${item.id}" data-action="delegation-details" title="View Details">📋</button>
                ${filter === 'outgoing' ? `
                  <button class="task-btn" data-id="${item.id}" data-action="delegation-edit" title="Edit">✏️</button>
                  <button class="task-btn" data-id="${item.id}" data-action="reassign" title="Reassign">↻</button>
                  <button class="task-btn danger" data-id="${item.id}" data-action="delegation-delete" title="Delete">🗑</button>
                ` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    },

    renderIncomingDelegationsGrouped(items, today, threeDaysStr) {
      const tbody = document.getElementById('delegationTableBody');
      
      // Group by project first, then by user
      const grouped = {};
      items.forEach(item => {
        const projectId = item.pid || 'no-project';
        const creatorId = item.createdById;
        
        if (!grouped[projectId]) grouped[projectId] = {};
        if (!grouped[projectId][creatorId]) grouped[projectId][creatorId] = [];
        grouped[projectId][creatorId].push(item);
      });

      let html = '';
      Object.keys(grouped).forEach(projectId => {
        const project = projectId === 'no-project' ? null : Store.getProject(parseInt(projectId, 10));
        const projectName = project ? `${project.icon} ${project.name}` : '📋 No Project';
        
        // Project header row
        html += `
          <tr style="background: var(--bg-hover);">
            <td colspan="7" style="font-weight:700;padding:12px 16px;font-size:0.95rem;">
              ${escapeHtml(projectName)}
            </td>
          </tr>
        `;
        
        // Group by user within project
        Object.keys(grouped[projectId]).forEach(creatorId => {
          const creator = Store.getUser(creatorId); // Don't parse - user IDs are strings
          const userTasks = grouped[projectId][creatorId];
          
          // User sub-header
          html += `
            <tr style="background: var(--bg-card);">
              <td colspan="7" style="padding:8px 16px 8px 32px;">
                <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:0.85rem;">
                  <span class="assignee-avatar" style="background:${creator?.color || '#6366f1'};width:20px;height:20px;font-size:0.65rem;">${getInitials(creator?.name || '?')}</span>
                  <span>Delegated by ${escapeHtml(creator?.name || 'Unknown')}</span>
                  <span style="color:var(--text-muted);font-weight:400;">(${userTasks.length} task${userTasks.length !== 1 ? 's' : ''})</span>
                </div>
              </td>
            </tr>
          `;
          
          // Tasks for this user
          userTasks.forEach(item => {
            const status = item.status || (item.done ? 'done' : 'todo');
            
            // Status icon
            let statusIcon = '🟢';
            let statusText = 'On Track';
            if (item.done) {
              statusIcon = '✅';
              statusText = 'Done';
            } else if (item.date && item.date < today) {
              statusIcon = '🔴';
              statusText = 'Overdue';
            } else if (status === 'in-progress' || status === 'in-review' || status === 'testing') {
              statusIcon = '🟡';
              statusText = 'In Progress';
            } else if (item.date && item.date <= threeDaysStr) {
              statusIcon = '⏰';
              statusText = 'Due Soon';
            }

            // Progress calculation
            const timeEstimate = item.timeEstimate || 0;
            const timeSpent = item.timeSpent || 0;
            let progress = 0;
            if (item.done) {
              progress = 100;
            } else if (timeEstimate > 0) {
              progress = Math.min(100, Math.round((timeSpent / timeEstimate) * 100));
            } else {
              const statusProgress = {
                'todo': 0,
                'in-progress': 50,
                'in-review': 75,
                'testing': 90,
                'blocked': 25,
                'done': 100
              };
              progress = statusProgress[status] || 0;
            }

            const progressClass = progress >= 100 ? 'success' : progress >= 50 ? '' : progress >= 25 ? 'warning' : 'danger';

            // Last updated
            const lastActivity = Store.getActivities(item.id).sort((a, b) => b.createdAt - a.createdAt)[0];
            const lastUpdated = lastActivity 
              ? this.formatTimeAgo(lastActivity.createdAt)
              : this.formatTimeAgo(item.createdAt);

            // Due date formatting
            let dueDateText = 'No due date';
            if (item.date) {
              const dueDate = new Date(item.date + 'T00:00:00');
              const diffDays = Math.ceil((dueDate - new Date(today + 'T00:00:00')) / (1000 * 60 * 60 * 24));
              if (diffDays < 0) {
                dueDateText = `${Math.abs(diffDays)}d overdue`;
              } else if (diffDays === 0) {
                dueDateText = 'Today';
              } else if (diffDays === 1) {
                dueDateText = 'Tomorrow';
              } else {
                dueDateText = `${diffDays}d`;
              }
            }

            // Priority color for incoming delegations
            const priorityColors = {
              high: '#ef4444',
              medium: '#f59e0b',
              low: '#10b981'
            };
            const priorityColor = priorityColors[item.priority] || '#6b7280';
            const priorityBorder = `border-left: 3px solid ${priorityColor};`;

            // Additional properties
            const timeEstimateDisplay = item.timeEstimate ? `⏱️ ${item.timeEstimate}m` : '';
            const timeSpentDisplay = item.timeSpent ? ` / ${item.timeSpent}m spent` : '';
            const timeDisplay = timeEstimateDisplay ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">${timeEstimateDisplay}${timeSpentDisplay}</div>` : '';
            const attachmentsCount = (item.attachments || []).length;
            const attachmentsDisplay = attachmentsCount > 0 ? `<span style="font-size:0.7rem;color:var(--text-muted);">📎 ${attachmentsCount}</span>` : '';

            html += `
              <tr style="${priorityBorder}">
                <td style="padding-left:48px;">
                  <div style="font-weight:500;">${escapeHtml(item.text)}</div>
                  ${timeDisplay}
                  <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;">
                    ${attachmentsDisplay}
                    <span style="font-size:0.7rem;padding:2px 6px;border-radius:4px;background:${priorityColor}20;color:${priorityColor};font-weight:600;">${item.priority}</span>
                  </div>
                </td>
                <td>
                  <span style="color:${item.date && item.date < today && !item.done ? 'var(--danger)' : 'var(--text-sub)'};">${dueDateText}</span>
                  ${item.time ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">🕐 ${item.time}</div>` : ''}
                </td>
                <td>
                  <span class="delegation-status-icon">
                    ${statusIcon} ${statusText}
                  </span>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <div class="delegation-progress-bar">
                      <div class="delegation-progress-fill ${progressClass}" style="width:${progress}%"></div>
                    </div>
                    <span style="font-size:0.8rem;color:var(--text-sub);">${progress}%</span>
                  </div>
                </td>
                <td style="font-size:0.85rem;color:var(--text-sub);">${lastUpdated}</td>
                <td>
                  <div style="display:flex;gap:6px;">
                    <button class="task-btn" data-id="${item.id}" data-action="delegation-details" title="View Timeline">📋</button>
                  </div>
                </td>
              </tr>
            `;
          });
        });
      });

      tbody.innerHTML = html;
    },

    renderDelegationTimeline(itemId) {
      const item = Store.items.find(i => i.id === parseInt(itemId, 10));
      if (!item) return;

      const history = Store.getDelegationHistory(itemId);
      const container = document.getElementById('taskDetailTabContent');

      if (history.length === 0) {
        container.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted);">No delegation history</div>';
        return;
      }

      container.innerHTML = `
        <div class="delegation-timeline">
          ${history.map(h => {
            const user = Store.getUser(h.userId);
            const date = new Date(h.timestamp);
            const timeStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + 
                           date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

            return `
              <div class="delegation-timeline-item">
                <div class="delegation-timeline-time">${timeStr}</div>
                <div class="delegation-timeline-content">
                  <div class="delegation-timeline-action">${escapeHtml(h.message)}</div>
                  ${user ? `<div class="delegation-timeline-details">by ${escapeHtml(user.name)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    },

    // ============================================================
    //              SHIFT WORKSPACE — main dispatcher
    // ------------------------------------------------------------
    // The `date` arg is preserved for backward compatibility. When
    // provided it syncs into State.shiftWorkspace.date so legacy
    // callers still land on the right day.
    // ============================================================
    renderShiftBoard(date = null) {
      const ws = State.shiftWorkspace;
      if (date) ws.date = date;
      if (!ws.date) ws.date = getToday();
      if (!ws.weekStart) ws.weekStart = this.getMondayIso(new Date());

      // Sync mode tabs + containers.
      document.querySelectorAll('.shift-ws-mode-tab').forEach(t => {
        const active = t.dataset.mode === ws.mode;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.shift-ws-mode-container').forEach(c => {
        c.classList.toggle('active', c.dataset.mode === ws.mode);
      });

      // Sync filter bar inputs from state (idempotent).
      this.syncShiftWorkspaceFilters();

      // Sync date input (Day mode shows date, Week mode shows Monday of visible week).
      const dateEl = document.getElementById('shiftWsDate');
      if (dateEl) dateEl.value = ws.mode === 'week' ? ws.weekStart : ws.date;

      // Toggle Day-only filter visibility.
      document.querySelectorAll('.shift-ws-day-only').forEach(el => {
        el.classList.toggle('shift-ws-hide', ws.mode !== 'day');
      });

      // Coverage strip only shown in Day mode.
      const coverageStripEl = document.getElementById('shiftWsCoverageStrip');
      if (coverageStripEl) coverageStripEl.classList.toggle('shift-ws-hide', ws.mode !== 'day');
      if (ws.mode === 'day') this.renderShiftCoverageStrip(ws.date);

      // Active filter chips + bulk bar sync.
      this.renderShiftActiveFilters();
      this.syncShiftBulkBar();

      if (ws.mode === 'week') this.renderShiftWeek();
      else if (ws.mode === 'coverage') this.renderShiftCoverage();
      else this.renderShiftDay();
    },

    // Sync filter bar inputs from state. Only populates selects once
    // unless list has changed length (shifts rarely change at runtime).
    syncShiftWorkspaceFilters() {
      const ws = State.shiftWorkspace;
      const shiftSel = document.getElementById('shiftWsShiftFilter');
      if (shiftSel) {
        const expected = Store.shifts.length + 2; // + "all" + "off"
        if (shiftSel.children.length !== expected) {
          shiftSel.innerHTML = '<option value="">All shifts</option>' +
            Store.shifts.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('') +
            '<option value="off">Off duty</option>';
        }
        shiftSel.value = ws.shiftFilter || '';
      }
      const roleSel = document.getElementById('shiftWsRole');
      if (roleSel) roleSel.value = ws.roleFilter || '';
      const unassigned = document.getElementById('shiftWsUnassigned');
      if (unassigned) unassigned.checked = !!ws.showUnassignedOnly;
      const searchEl = document.getElementById('shiftWsSearch');
      if (searchEl && searchEl !== document.activeElement) searchEl.value = ws.search || '';

      // Populate bulk-assign shift list (also rarely changes).
      const bulkShift = document.getElementById('shiftWsBulkShift');
      if (bulkShift && bulkShift.children.length !== Store.shifts.length + 2) {
        bulkShift.innerHTML = '<option value="">Choose shift…</option>' +
          Store.shifts.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('') +
          '<option value="__off">Off (remove assignment)</option>';
      }
    },

    renderShiftActiveFilters() {
      const host = document.getElementById('shiftWsActiveFilters');
      if (!host) return;
      const ws = State.shiftWorkspace;
      const chips = [];
      if (ws.roleFilter) chips.push({ key: 'role', label: 'Role: ' + getRoleLabel(ws.roleFilter) });
      if (ws.shiftFilter && ws.mode === 'day') {
        const s = ws.shiftFilter === 'off' ? 'Off duty' : (Store.getShift(ws.shiftFilter)?.name || 'Unknown');
        chips.push({ key: 'shift', label: 'Shift: ' + s });
      }
      if (ws.showUnassignedOnly) chips.push({ key: 'unassigned', label: 'Unassigned only' });
      if (ws.search) chips.push({ key: 'search', label: 'Search: "' + ws.search + '"' });
      host.innerHTML = chips.length === 0 ? '' :
        chips.map(c => `<button class="shift-ws-chip" data-clear="${c.key}" title="Remove filter">${escapeHtml(c.label)} ✕</button>`).join('') +
        `<button class="shift-ws-chip shift-ws-chip-clear" data-clear="all" title="Clear all filters">Clear all</button>`;
    },

    syncShiftBulkBar() {
      const bar = document.getElementById('shiftWsBulkBar');
      if (!bar) return;
      const sel = State.shiftWorkspace.selectedUsers || [];
      bar.classList.toggle('shift-ws-bulk-visible', sel.length > 0);
      bar.setAttribute('aria-hidden', sel.length === 0 ? 'true' : 'false');
      const countEl = document.getElementById('shiftWsBulkCount');
      if (countEl) countEl.textContent = sel.length;
    },

    // ============================================================
    //                 SHIFT WORKSPACE — Day mode
    // ============================================================
    renderShiftCoverageStrip(date) {
      const host = document.getElementById('shiftWsCoverageStrip');
      if (!host) return;
      const cov = this.computeShiftCoverage(date);
      const label = new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
      });
      const shiftCards = Store.shifts.map(s => {
        const n = cov.counts[s.id] || 0;
        const target = cov.targets[s.id] || 1;
        const under = n < target;
        return `
          <div class="shift-ws-cov-card ${under ? 'understaffed' : ''}" style="--shift-color:${s.color || '#6366f1'}" title="${s.startHour}:00–${s.endHour}:00">
            <div class="shift-ws-cov-card-head">
              <span class="shift-ws-cov-dot"></span>
              <span class="shift-ws-cov-name">${escapeHtml(s.name)}</span>
              ${under ? `<span class="shift-ws-cov-warning" title="Below minimum staffing">⚠</span>` : ''}
            </div>
            <div class="shift-ws-cov-count">${n}<span class="shift-ws-cov-target"> / ${target}</span></div>
            <div class="shift-ws-cov-sub">${under ? `Need ${target - n} more` : 'Staffed'}</div>
          </div>
        `;
      }).join('');
      host.innerHTML = `
        <div class="shift-ws-cov-label">
          <div class="shift-ws-cov-date">${label}</div>
          <div class="shift-ws-cov-meta">${cov.total} members · ${cov.offDuty} off duty${cov.understaffed.length ? ` · <span class="shift-ws-cov-alert">${cov.understaffed.length} shift${cov.understaffed.length === 1 ? '' : 's'} understaffed</span>` : ''}</div>
        </div>
        <div class="shift-ws-cov-grid">${shiftCards}</div>
      `;
    },

    renderShiftDay() {
      const host = document.getElementById('shiftWsDayBody');
      if (!host) return;
      const ws = State.shiftWorkspace;
      const targetDate = ws.date;
      const users = this.filterShiftUsers(Store.users);

      // Group filtered users by shift on the target date.
      const groups = Object.create(null);
      for (const u of users) {
        const sh = Store.getUserShift(u.id, targetDate);
        const key = sh ? sh.id : 'off';
        if (!groups[key]) groups[key] = [];
        groups[key].push({ user: u, shift: sh });
      }
      // Order: configured shifts first (in definition order), then Off Duty.
      const order = Store.shifts.map(s => s.id).concat(['off']);
      let keys = order.filter(k => (groups[k] && groups[k].length) || k !== 'off');
      if (ws.shiftFilter) keys = keys.filter(k => k === ws.shiftFilter);

      const selected = new Set(ws.selectedUsers || []);

      const renderCard = ({ user, shift }) => {
        const taskCount = Store.items.filter(i => i.assigneeId === user.id && !i.done && !i.archived).length;
        const overdueTasks = Store.items.filter(i => i.assigneeId === user.id && i.date && i.date < targetDate && !i.done && !i.archived).length;
        const fromPattern = shift && shift._fromPattern;
        return `
          <div class="shift-ws-user-card${selected.has(user.id) ? ' selected' : ''}${fromPattern ? ' from-pattern' : ''}" draggable="true" data-user-id="${user.id}" data-shift-id="${shift ? shift.id : ''}">
            <label class="shift-ws-user-select">
              <input type="checkbox" class="shift-ws-user-check" data-user-id="${user.id}" ${selected.has(user.id) ? 'checked' : ''} aria-label="Select ${escapeHtml(user.name)} for bulk actions">
            </label>
            <div class="shift-ws-user-head">
              <div class="team-avatar" style="background:${user.color}">${getInitials(user.name)}</div>
              <div class="shift-ws-user-info">
                <div class="shift-ws-user-name">${escapeHtml(user.name)}</div>
                <span class="team-role-badge role-${user.role}">${getRoleLabel(user.role)}</span>
              </div>
              ${fromPattern ? `<span class="shift-ws-pattern-dot" title="From recurring pattern">↻</span>` : ''}
            </div>
            <div class="shift-ws-user-stats">
              <div class="shift-ws-user-stat"><span>${taskCount}</span><small>Tasks</small></div>
              <div class="shift-ws-user-stat${overdueTasks > 0 ? ' danger' : ''}"><span>${overdueTasks}</span><small>Overdue</small></div>
            </div>
            <div class="shift-ws-user-actions">
              <select class="shift-ws-user-shift-select" data-user-id="${user.id}" aria-label="Assign shift for ${escapeHtml(user.name)}">
                <option value="">No shift</option>
                ${Store.shifts.map(s => `<option value="${s.id}"${shift && shift.id === s.id ? ' selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
              </select>
              <button class="btn btn-secondary btn-xs view-user-tasks-btn" data-user-id="${user.id}" title="View tasks">Tasks</button>
              <button class="btn btn-secondary btn-xs shift-ws-callback-btn" data-user-id="${user.id}" title="Log a callback during this member's shift">📞</button>
              <button class="btn btn-secondary btn-xs shift-ws-pattern-btn" data-user-id="${user.id}" title="Set recurring pattern for this member">↻</button>
            </div>
          </div>
        `;
      };

      const html = keys.map(k => {
        const shift = k === 'off' ? null : Store.getShift(k);
        const entries = groups[k] || [];
        const name = shift ? shift.name : 'Off Duty';
        const icon = shift ? '🕐' : '💤';
        const color = shift ? (shift.color || '#6366f1') : '#888';
        const hours = shift ? `${shift.startHour}:00–${shift.endHour}:00` : '';
        const target = shift ? (shift.minStaff || 1) : 0;
        const under = shift && entries.length < target;
        return `
          <div class="shift-ws-group${under ? ' understaffed' : ''}" data-shift-id="${shift ? shift.id : 'off'}" style="--shift-color:${color}">
            <div class="shift-ws-group-head">
              <div class="shift-ws-group-title">
                <span class="shift-ws-group-icon">${icon}</span>
                <div>
                  <div class="shift-ws-group-name">${escapeHtml(name)}${shift ? `<span class="shift-ws-group-hours">${hours}</span>` : ''}</div>
                  <div class="shift-ws-group-meta">
                    ${entries.length} member${entries.length === 1 ? '' : 's'}
                    ${under ? `<span class="shift-ws-warning-chip">Need ${target - entries.length} more</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="shift-ws-group-actions">
                ${shift ? `<button class="btn btn-secondary btn-xs shift-ws-group-select-all" data-shift-id="${shift.id}" title="Select all members of this shift">Select all</button>` : ''}
                ${shift ? `<button class="btn btn-secondary btn-xs shift-ws-group-copy" data-shift-id="${shift.id}" title="Copy this shift's roster to tomorrow">📋 Copy → tomorrow</button>` : ''}
              </div>
            </div>
            <div class="shift-ws-group-body shift-ws-drop" data-shift-id="${shift ? shift.id : 'off'}">
              ${entries.length === 0 ? `<div class="shift-ws-empty-drop">Drop members here to assign ${escapeHtml(name)}</div>` : entries.map(renderCard).join('')}
            </div>
          </div>
        `;
      }).join('');

      host.innerHTML = html || `<div class="shift-ws-empty">No members match the current filters</div>`;
    },

    // ============================================================
    //                SHIFT WORKSPACE — Week mode
    // ============================================================
    renderShiftWeek() {
      const host = document.getElementById('shiftWsWeekBody');
      if (!host) return;
      const ws = State.shiftWorkspace;
      const weekStart = ws.weekStart || this.getMondayIso(new Date());
      const days = this.getDateRange(weekStart, 7);
      const users = this.filterShiftUsers(Store.users);
      const todayIso = getToday();
      const selected = new Set(ws.selectedUsers || []);

      const dayHeader = days.map(d => {
        const dt = new Date(d + 'T00:00:00');
        const isToday = d === todayIso;
        const weekend = dt.getDay() === 0 || dt.getDay() === 6;
        return `
          <div class="shift-ws-week-day-head${isToday ? ' today' : ''}${weekend ? ' weekend' : ''}">
            <div class="shift-ws-week-dow">${dt.toLocaleDateString('en-US', { weekday: 'short' })}</div>
            <div class="shift-ws-week-dnum">${dt.getDate()}</div>
          </div>
        `;
      }).join('');

      const rows = users.map(u => {
        const cells = days.map(d => {
          const sh = Store.getUserShift(u.id, d);
          const color = sh ? (sh.color || '#6366f1') : 'transparent';
          const initial = sh ? (sh.name || '').charAt(0) : '';
          const fromPattern = sh && sh._fromPattern;
          return `
            <button type="button" class="shift-ws-week-cell shift-ws-week-drop${sh ? ' filled' : ''}${fromPattern ? ' from-pattern' : ''}"
                    data-user-id="${u.id}" data-date="${d}" data-shift-id="${sh ? sh.id : ''}"
                    title="${sh ? `${escapeHtml(sh.name)} (${sh.startHour}:00–${sh.endHour}:00)${fromPattern ? ' · from pattern' : ''}` : 'Click to assign shift'}"
                    aria-label="${escapeHtml(u.name)} on ${d}${sh ? ': ' + escapeHtml(sh.name) : ': no shift'}">
              ${sh ? `<span class="shift-ws-week-chip" draggable="true" data-user-id="${u.id}" data-date="${d}" data-shift-id="${sh.id}" style="background:${color}">${escapeHtml(initial)}</span>` : ''}
            </button>
          `;
        }).join('');

        // Quick row stats: total weekday shifts + total hours.
        let assignedCount = 0;
        let hoursSum = 0;
        for (const d of days) {
          const sh = Store.getUserShift(u.id, d);
          if (sh) {
            assignedCount++;
            let hours = sh.endHour - sh.startHour;
            if (hours <= 0) hours += 24; // overnight
            hoursSum += hours;
          }
        }

        return `
          <div class="shift-ws-week-row" data-user-id="${u.id}">
            <div class="shift-ws-week-label">
              <input type="checkbox" class="shift-ws-user-check" data-user-id="${u.id}" ${selected.has(u.id) ? 'checked' : ''} aria-label="Select ${escapeHtml(u.name)} for bulk actions">
              <div class="team-avatar" style="background:${u.color}">${getInitials(u.name)}</div>
              <div class="shift-ws-week-label-body">
                <div class="shift-ws-week-label-name">${escapeHtml(u.name)}</div>
                <div class="shift-ws-week-label-meta">${assignedCount}/7 days · ${hoursSum}h</div>
              </div>
            </div>
            <div class="shift-ws-week-cells">${cells}</div>
          </div>
        `;
      }).join('');

      // Nav header + legend.
      const startLabel = new Date(weekStart + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const endLabel = new Date(days[6] + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const legend = Store.shifts.map(s => `<span class="shift-ws-legend-item"><span class="shift-ws-legend-swatch" style="background:${s.color || '#6366f1'}"></span>${escapeHtml(s.name)}</span>`).join('');

      host.innerHTML = `
        <div class="shift-ws-week-nav">
          <button class="btn btn-secondary btn-xs" id="shiftWsWeekPrev">◂</button>
          <button class="btn btn-secondary btn-xs" id="shiftWsWeekToday">This week</button>
          <button class="btn btn-secondary btn-xs" id="shiftWsWeekNext">▸</button>
          <div class="shift-ws-week-range">${startLabel} – ${endLabel}</div>
          <div class="shift-ws-week-legend">${legend}</div>
        </div>
        <div class="shift-ws-week-scroll">
          <div class="shift-ws-week-grid">
            <div class="shift-ws-week-header-row">
              <div class="shift-ws-week-corner">Member</div>
              <div class="shift-ws-week-days">${dayHeader}</div>
            </div>
            ${rows || `<div class="shift-ws-empty">No members match the current filters</div>`}
          </div>
        </div>
      `;
    },

    // ============================================================
    //              SHIFT WORKSPACE — Coverage mode
    // ============================================================
    renderShiftCoverage() {
      const host = document.getElementById('shiftWsCoverageBody');
      if (!host) return;
      const ws = State.shiftWorkspace;
      const weekStart = ws.weekStart || this.getMondayIso(new Date());
      const days = this.getDateRange(weekStart, 14);
      const todayIso = getToday();

      // Build per-day headcount per shift.
      const byDay = days.map(d => ({ date: d, cov: this.computeShiftCoverage(d) }));

      // Scale: max across range for a stacked bar.
      let maxTotal = 1;
      for (const row of byDay) {
        let total = 0;
        for (const s of Store.shifts) total += row.cov.counts[s.id] || 0;
        if (total > maxTotal) maxTotal = total;
      }

      const bars = byDay.map(({ date, cov }) => {
        const dt = new Date(date + 'T00:00:00');
        const isToday = date === todayIso;
        const weekend = dt.getDay() === 0 || dt.getDay() === 6;
        const segs = Store.shifts.map(s => {
          const n = cov.counts[s.id] || 0;
          if (n === 0) return '';
          const pct = Math.round((n / maxTotal) * 100);
          return `<div class="shift-ws-coverage-seg" style="height:${pct}%;background:${s.color || '#6366f1'}" title="${escapeHtml(s.name)}: ${n}"><span>${n}</span></div>`;
        }).join('');
        const hasGap = cov.understaffed.length > 0;
        return `
          <button type="button" class="shift-ws-coverage-col${isToday ? ' today' : ''}${weekend ? ' weekend' : ''}${hasGap ? ' has-gap' : ''}" data-date="${date}" aria-label="${date} ${hasGap ? ' (understaffed)' : ''}">
            <div class="shift-ws-coverage-bar">${segs}</div>
            <div class="shift-ws-coverage-col-label">
              <div>${dt.toLocaleDateString('en-US', { weekday: 'short' })}</div>
              <div>${dt.getDate()}</div>
              ${hasGap ? `<div class="shift-ws-coverage-gap-dot" title="Understaffed: ${cov.understaffed.map(id => Store.getShift(id)?.name).filter(Boolean).join(', ')}"></div>` : ''}
            </div>
          </button>
        `;
      }).join('');

      // Shift-level summary table.
      const shiftSummary = Store.shifts.map(s => {
        let sum = 0, min = Infinity, max = -Infinity, underDays = 0;
        const target = s.minStaff || 1;
        for (const { cov } of byDay) {
          const n = cov.counts[s.id] || 0;
          sum += n;
          if (n < min) min = n;
          if (n > max) max = n;
          if (n < target) underDays++;
        }
        const avg = byDay.length ? (sum / byDay.length).toFixed(1) : '0';
        return `
          <tr>
            <td><span class="shift-ws-legend-swatch" style="background:${s.color || '#6366f1'}"></span> ${escapeHtml(s.name)}</td>
            <td>${avg}</td>
            <td>${min === Infinity ? 0 : min}</td>
            <td>${max === -Infinity ? 0 : max}</td>
            <td>${target}</td>
            <td class="${underDays > 0 ? 'shift-ws-danger' : ''}">${underDays}</td>
          </tr>
        `;
      }).join('');

      const startLabel = new Date(weekStart + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const endLabel = new Date(days[days.length - 1] + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

      host.innerHTML = `
        <div class="shift-ws-week-nav">
          <button class="btn btn-secondary btn-xs" id="shiftWsWeekPrev">◂</button>
          <button class="btn btn-secondary btn-xs" id="shiftWsWeekToday">This week</button>
          <button class="btn btn-secondary btn-xs" id="shiftWsWeekNext">▸</button>
          <div class="shift-ws-week-range">${startLabel} – ${endLabel}</div>
          <div class="shift-ws-coverage-help">Click a column to drill into that day</div>
        </div>
        <div class="shift-ws-coverage-chart">${bars}</div>
        <div class="shift-ws-coverage-summary">
          <table>
            <thead>
              <tr><th>Shift</th><th>Avg</th><th>Min</th><th>Max</th><th>Target</th><th>Under days</th></tr>
            </thead>
            <tbody>${shiftSummary}</tbody>
          </table>
        </div>
      `;
    },

    // ============================================================
    //                     CALLBACKS VIEW
    // ------------------------------------------------------------
    // Role-aware: employees see Mine only, lead/manager can switch
    // between Mine/Team, upper management can switch Mine/Team/All.
    // ============================================================
    renderCallbacksView() {
      const currentUser = Store.getCurrentUser();
      const level = getRoleLevel(currentUser.role);
      const cv = State.callbacksView;

      // Show/hide role-locked tabs; clamp scope if user lost privileges.
      const teamTab = document.querySelector('.callback-mode-tab[data-scope="team"]');
      const allTab = document.querySelector('.callback-mode-tab[data-scope="all"]');
      if (teamTab) teamTab.classList.toggle('hidden', level < 2);
      if (allTab) allTab.classList.toggle('hidden', level < 4);
      if (cv.scope === 'all' && level < 4) cv.scope = level >= 2 ? 'team' : 'mine';
      if (cv.scope === 'team' && level < 2) cv.scope = 'mine';

      // Build the base list for the selected scope.
      let base;
      if (cv.scope === 'all') base = Store.callbacks.slice();
      else if (cv.scope === 'team') {
        const allowed = new Set([currentUser.id, ...Store.getSubordinates(currentUser.id).map(u => u.id)]);
        base = Store.callbacks.filter(c => allowed.has(c.assigneeId));
      } else {
        base = Store.callbacks.filter(c => c.assigneeId === currentUser.id);
      }

      // Apply toolbar filters.
      const now = Date.now();
      if (cv.search) {
        const q = cv.search.toLowerCase();
        base = base.filter(c =>
          (c.contactName || '').toLowerCase().includes(q) ||
          (c.contactPhone || '').toLowerCase().includes(q) ||
          (c.reason || '').toLowerCase().includes(q) ||
          (c.notes || '').toLowerCase().includes(q)
        );
      }
      if (cv.assigneeFilter) base = base.filter(c => c.assigneeId === cv.assigneeFilter);
      if (cv.shiftFilter) {
        if (cv.shiftFilter === '__none') base = base.filter(c => !c.shiftId);
        else base = base.filter(c => c.shiftId === cv.shiftFilter);
      }
      if (cv.dateFilter) base = base.filter(c => c.shiftDate === cv.dateFilter);

      // Status filter applied to the flat list first; bucketing still groups.
      //
      // ACTIVE view gets special treatment: in addition to everything
      // that's still pending we also keep callbacks completed today so
      // they surface in the "✅ Completed today" bucket. Without this,
      // finishing a callback from the default Active view made the item
      // disappear from the screen entirely (looking like the action
      // didn't register).
      const todayIso = getToday();
      let statusFiltered = base.slice();
      if (cv.status === 'pending') {
        statusFiltered = base.filter(c => c.status === 'pending' && !Store.isCallbackOverdue(c, now));
      } else if (cv.status === 'overdue') {
        statusFiltered = base.filter(c => Store.isCallbackOverdue(c, now));
      } else if (cv.status === 'active') {
        statusFiltered = base.filter(c => {
          if (c.status === 'pending') return true;
          if (c.status === 'completed' && c.completedAt) {
            const compDate = new Date(c.completedAt).toISOString().split('T')[0];
            return compDate === todayIso;
          }
          return false;
        });
      } else if (cv.status === 'completed') {
        statusFiltered = base.filter(c => c.status === 'completed');
      } else if (cv.status === 'cancelled') {
        statusFiltered = base.filter(c => c.status === 'cancelled');
      }

      const buckets = Store.bucketCallbacks(statusFiltered, now);

      // Sync toolbar UI (idempotent).
      this.syncCallbackToolbar();
      this.renderCallbackKpis(base, buckets, now);
      this.renderCallbackActiveFilters();
      this.renderCallbackAlertBanner(base, buckets);

      // Render the bucket groups.
      const host = document.getElementById('callbackBuckets');
      if (!host) return;
      const parts = [];
      if (buckets.overdue.length && cv.status !== 'completed' && cv.status !== 'cancelled') {
        parts.push(this._renderCallbackGroup('🚨 Overdue from past shifts', buckets.overdue, { tone: 'danger' }));
      }
      if (buckets.currentShift.length && ['active','pending','all'].includes(cv.status)) {
        parts.push(this._renderCallbackGroup('📞 Pending this shift', buckets.currentShift, { tone: 'primary' }));
      }
      if (buckets.upcoming.length && ['active','pending','all'].includes(cv.status)) {
        parts.push(this._renderCallbackGroup('🗓 Scheduled for upcoming shifts', buckets.upcoming, { tone: 'muted' }));
      }
      if (buckets.completedToday.length && ['completed','all','active'].includes(cv.status)) {
        parts.push(this._renderCallbackGroup('✅ Completed today', buckets.completedToday, { tone: 'success', collapsed: cv.status === 'active' }));
      }
      if (cv.status === 'completed' && buckets.other.length) {
        parts.push(this._renderCallbackGroup('✅ Completed (earlier)', buckets.other.filter(c => c.status === 'completed'), { tone: 'success' }));
      }
      if (cv.status === 'cancelled' && buckets.cancelled.length) {
        parts.push(this._renderCallbackGroup('⛔ Cancelled', buckets.cancelled, { tone: 'muted' }));
      }
      if (cv.status === 'all' && (buckets.other.length || buckets.cancelled.length)) {
        const rest = [].concat(buckets.other, buckets.cancelled);
        if (rest.length) parts.push(this._renderCallbackGroup('Other', rest, { tone: 'muted' }));
      }
      if (parts.length === 0) {
        parts.push(`<div class="callback-empty">No callbacks match the current filters.${cv.scope === 'mine' ? ' Click <strong>+ New callback</strong> to log one.' : ''}</div>`);
      }
      host.innerHTML = parts.join('');
    },

    // Populate the toolbar selects and sync values from state.
    syncCallbackToolbar() {
      const cv = State.callbacksView;
      const currentUser = Store.getCurrentUser();

      // Highlight the active scope tab.
      document.querySelectorAll('.callback-mode-tab').forEach(t => {
        const active = t.dataset.scope === cv.scope;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      // Search box — don't clobber while typing.
      const searchEl = document.getElementById('callbackSearch');
      if (searchEl && searchEl !== document.activeElement) searchEl.value = cv.search || '';

      // Status filter.
      const statusEl = document.getElementById('callbackStatusFilter');
      if (statusEl) statusEl.value = cv.status || 'active';

      // Assignee filter — populate with visible team members only.
      const assigneeEl = document.getElementById('callbackAssigneeFilter');
      if (assigneeEl) {
        const visible = cv.scope === 'all'
          ? Store.users
          : (cv.scope === 'team' ? [currentUser, ...Store.getSubordinates(currentUser.id)] : [currentUser]);
        const expected = visible.length + 1;
        if (assigneeEl.children.length !== expected) {
          assigneeEl.innerHTML = '<option value="">All members</option>' +
            visible.map(u => `<option value="${u.id}">${escapeHtml(u.name)}</option>`).join('');
        }
        assigneeEl.value = cv.assigneeFilter || '';
        assigneeEl.disabled = cv.scope === 'mine';
      }

      // Shift filter.
      const shiftEl = document.getElementById('callbackShiftFilter');
      if (shiftEl && shiftEl.children.length !== Store.shifts.length + 2) {
        shiftEl.innerHTML = '<option value="">All shifts</option>' +
          Store.shifts.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('') +
          '<option value="__none">No shift attached</option>';
      }
      if (shiftEl) shiftEl.value = cv.shiftFilter || '';

      const dateEl = document.getElementById('callbackDateFilter');
      if (dateEl) dateEl.value = cv.dateFilter || '';
    },

    renderCallbackKpis(base, buckets, now) {
      const host = document.getElementById('callbackKpis');
      if (!host) return;
      const pendingNow = base.filter(c => c.status === 'pending' && !Store.isCallbackOverdue(c, now)).length;
      const overdue = buckets.overdue.length;
      const completedToday = buckets.completedToday.length;
      const todayIso = getToday();
      const completedTodayTotal = base.filter(c =>
        c.status === 'completed' && c.completedAt &&
        new Date(c.completedAt).toISOString().split('T')[0] === todayIso
      ).length;
      const totalToday = base.filter(c => c.shiftDate === todayIso).length || 1;
      const completionRate = Math.round((completedTodayTotal / Math.max(totalToday, 1)) * 100);

      host.innerHTML = `
        <div class="callback-kpi"><span class="callback-kpi-label">Pending</span><span class="callback-kpi-value">${pendingNow}</span></div>
        <div class="callback-kpi ${overdue > 0 ? 'danger' : ''}"><span class="callback-kpi-label">🚨 Overdue</span><span class="callback-kpi-value">${overdue}</span></div>
        <div class="callback-kpi success"><span class="callback-kpi-label">✅ Completed today</span><span class="callback-kpi-value">${completedToday}</span></div>
        <div class="callback-kpi"><span class="callback-kpi-label">Completion rate</span><span class="callback-kpi-value">${completionRate}%</span></div>
      `;
    },

    renderCallbackActiveFilters() {
      const host = document.getElementById('callbackActiveFilters');
      if (!host) return;
      const cv = State.callbacksView;
      const chips = [];
      if (cv.search) chips.push({ key: 'search', label: `Search: "${cv.search}"` });
      if (cv.status && cv.status !== 'active') chips.push({ key: 'status', label: 'Status: ' + cv.status });
      if (cv.assigneeFilter) chips.push({ key: 'assignee', label: 'Member: ' + (Store.getUser(cv.assigneeFilter)?.name || '?') });
      if (cv.shiftFilter) {
        const s = cv.shiftFilter === '__none' ? 'No shift' : (Store.getShift(cv.shiftFilter)?.name || '?');
        chips.push({ key: 'shift', label: 'Shift: ' + s });
      }
      if (cv.dateFilter) chips.push({ key: 'date', label: 'Shift date: ' + cv.dateFilter });
      host.innerHTML = chips.length === 0 ? '' :
        chips.map(c => `<button class="callback-chip" data-clear="${c.key}">${escapeHtml(c.label)} ✕</button>`).join('') +
        '<button class="callback-chip callback-chip-clear" data-clear="all">Clear all</button>';
    },

    // Upper management: show a sticky red banner summarizing any
    // overdue callbacks in the active scope. Click to scope filter
    // to Overdue. Dismissible per-id list in state.
    renderCallbackAlertBanner(base, buckets) {
      const host = document.getElementById('callbackAlertBanner');
      if (!host) return;
      const currentUser = Store.getCurrentUser();
      const level = getRoleLevel(currentUser.role);
      // Only surface the banner for lead+ roles; employees already see overdue front and center.
      if (level < 2 || buckets.overdue.length === 0) {
        host.innerHTML = '';
        host.classList.remove('visible');
        return;
      }
      host.classList.add('visible');
      const byMember = Object.create(null);
      for (const cb of buckets.overdue) {
        (byMember[cb.assigneeId] = byMember[cb.assigneeId] || []).push(cb);
      }
      const memberSummary = Object.keys(byMember)
        .map(uid => `${escapeHtml(Store.getUser(uid)?.name || 'Unknown')} (${byMember[uid].length})`)
        .join(' · ');
      host.innerHTML = `
        <div class="callback-alert-icon">🚨</div>
        <div class="callback-alert-body">
          <div class="callback-alert-title">${buckets.overdue.length} overdue callback${buckets.overdue.length === 1 ? '' : 's'} from past shifts</div>
          <div class="callback-alert-sub">${memberSummary}</div>
        </div>
        <div class="callback-alert-actions">
          <button class="btn btn-primary btn-sm" id="callbackAlertShowOverdueBtn">Show overdue</button>
        </div>
      `;
    },

    // Render one bucket (overdue / current / upcoming / completed).
    _renderCallbackGroup(title, items, opts = {}) {
      if (!items || items.length === 0) return '';
      const tone = opts.tone || 'default';
      const rows = items.map(cb => this._renderCallbackCard(cb)).join('');
      const collapsedAttr = opts.collapsed ? ' data-collapsed="1"' : '';
      return `
        <div class="callback-group callback-group-${tone}"${collapsedAttr}>
          <div class="callback-group-head">
            <h3>${title} <span class="callback-group-count">${items.length}</span></h3>
            <button class="callback-group-toggle btn btn-secondary btn-xs" aria-label="Toggle">${opts.collapsed ? 'Show' : 'Hide'}</button>
          </div>
          <div class="callback-group-body">${rows}</div>
        </div>
      `;
    },

    _renderCallbackCard(cb) {
      const assignee = Store.getUser(cb.assigneeId);
      const shift = cb.shiftId ? Store.getShift(cb.shiftId) : null;
      const overdue = cb.status === 'pending' && Store.isCallbackOverdue(cb);
      const priorityIcon = cb.priority === 'urgent' ? '🔴' : cb.priority === 'high' ? '🟡' : '🟢';
      const outcomeLabel = cb.outcome
        ? ({ reached: '📞 Reached', voicemail: '📬 Voicemail', 'no-answer': '🔕 No answer', rescheduled: '⏭ Rescheduled', 'wrong-number': '❌ Wrong number' }[cb.outcome] || cb.outcome)
        : '';
      const phoneLink = cb.contactPhone ? `<a class="callback-phone" href="tel:${encodeURIComponent(cb.contactPhone)}" title="Call ${escapeHtml(cb.contactName)}">📞 ${escapeHtml(cb.contactPhone)}</a>` : '';
      const emailLink = cb.contactEmail ? `<a class="callback-email" href="mailto:${encodeURIComponent(cb.contactEmail)}">✉️ ${escapeHtml(cb.contactEmail)}</a>` : '';
      const dueTime = cb.dueTime ? `<span class="callback-due-time">⏰ ${escapeHtml(cb.dueTime)}</span>` : '';
      const shiftChip = shift ? `<span class="callback-shift-chip" style="--shift-color:${shift.color || '#6366f1'}">${escapeHtml(shift.name)}</span>` : '';
      const dateChip = cb.shiftDate ? `<span class="callback-date-chip">${cb.shiftDate}</span>` : '';
      const statusBadge = cb.status === 'completed' ? `<span class="callback-status-badge completed">✅ ${outcomeLabel || 'Completed'}</span>`
        : cb.status === 'cancelled' ? `<span class="callback-status-badge cancelled">⛔ Cancelled</span>`
        : cb.status === 'rescheduled' ? `<span class="callback-status-badge rescheduled">⏭ Rescheduled</span>`
        : overdue ? `<span class="callback-status-badge overdue">🚨 Overdue</span>`
        : `<span class="callback-status-badge pending">⏳ Pending</span>`;

      // Action row depends on status.
      let actions;
      if (cb.status === 'pending') {
        actions = `
          <button class="btn btn-primary btn-xs callback-action" data-action="complete" data-id="${cb.id}" title="Mark complete (record outcome)">✅ Complete</button>
          <button class="btn btn-secondary btn-xs callback-action" data-action="reschedule" data-id="${cb.id}" title="Reschedule to next shift">⏭ Reschedule</button>
          <button class="btn btn-secondary btn-xs callback-action" data-action="edit" data-id="${cb.id}">✎ Edit</button>
          <button class="btn btn-secondary btn-xs callback-action" data-action="reassign" data-id="${cb.id}" title="Reassign to another team member">👤 Reassign</button>
          <button class="btn btn-secondary btn-xs callback-action" data-action="cancel" data-id="${cb.id}" title="Cancel (not needed anymore)">⛔</button>
        `;
      } else {
        actions = `
          <button class="btn btn-secondary btn-xs callback-action" data-action="edit" data-id="${cb.id}">✎ Edit</button>
          <button class="btn btn-secondary btn-xs callback-action" data-action="reopen" data-id="${cb.id}" title="Reopen as pending">🔄 Reopen</button>
          <button class="btn btn-secondary btn-xs callback-action" data-action="delete" data-id="${cb.id}" title="Delete">🗑</button>
        `;
      }

      return `
        <div class="callback-card ${overdue ? 'overdue' : ''} status-${cb.status}" data-id="${cb.id}">
          <div class="callback-card-head">
            <div class="callback-card-title">
              <span class="callback-priority" title="Priority: ${cb.priority}">${priorityIcon}</span>
              <span class="callback-contact-name">${escapeHtml(cb.contactName || '(no name)')}</span>
              ${statusBadge}
            </div>
            <div class="callback-card-meta">
              ${assignee ? `<span class="callback-assignee"><span class="team-avatar callback-avatar" style="background:${assignee.color}">${getInitials(assignee.name)}</span>${escapeHtml(assignee.name)}</span>` : ''}
              ${shiftChip}
              ${dateChip}
              ${dueTime}
            </div>
          </div>
          <div class="callback-card-contact">
            ${phoneLink}
            ${emailLink}
          </div>
          <div class="callback-card-reason">${escapeHtml(cb.reason || '(no reason)')}</div>
          ${cb.notes ? `<div class="callback-card-notes">${escapeHtml(cb.notes)}</div>` : ''}
          <div class="callback-card-actions">${actions}</div>
        </div>
      `;
    },

    // Sidebar badge: show overdue count in the visible scope for the
    // current user. Red pill when > 0, hidden otherwise.
    renderCallbackSidebarBadge() {
      const badge = document.getElementById('callbackSidebarBadge');
      if (!badge) return;
      const currentUser = Store.getCurrentUser();
      const list = Store.getVisibleCallbacks(currentUser.id);
      const overdue = list.filter(c => Store.isCallbackOverdue(c)).length;
      if (overdue > 0) {
        badge.textContent = overdue;
        badge.classList.add('visible');
      } else {
        badge.textContent = '';
        badge.classList.remove('visible');
      }
    },

    renderMySchedule() {
      const currentUser = Store.getCurrentUser();
      const today = new Date();
      
      // Render calendar for current month
      const year = today.getFullYear();
      const month = today.getMonth();
      const firstDay = new Date(year, month, 1);
      const lastDay = new Date(year, month + 1, 0);
      
      let calendarHtml = '<div class="calendar-month">';
      
      // Day headers
      const dayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      dayHeaders.forEach(day => {
        calendarHtml += `<div style="text-align:center;font-weight:600;font-size:0.8rem;padding:8px;color:var(--text-sub);">${day}</div>`;
      });

      // Fill in dates
      for (let i = 0; i < firstDay.getDay(); i++) {
        calendarHtml += '<div class="calendar-day other-month"></div>';
      }

      for (let day = 1; day <= lastDay.getDate(); day++) {
        const date = new Date(year, month, day).toISOString().split('T')[0];
        const shift = Store.getUserShift(currentUser.id, date);
        const shiftClass = shift ? shift.id.replace('shift-', '') : '';
        
        calendarHtml += `
          <div class="calendar-day ${shiftClass} ${shiftClass ? 'has-shift' : ''}">
            <strong>${day}</strong>
            ${shift ? `<span style="font-size:0.6rem;">${shift.name}</span>` : ''}
          </div>
        `;
      }

      calendarHtml += '</div>';
      const calendarEl = document.getElementById('shiftScheduleCalendar');
      if (calendarEl) calendarEl.innerHTML = calendarHtml;

      // Render upcoming shifts
      const upcoming = Store.getUpcomingShiftChanges(currentUser.id, 30);
      const upcomingHtml = upcoming.map(assignment => {
        const shift = Store.getShift(assignment.shiftId);
        return `
          <div class="shift-item" style="border-left-color: ${shift?.color || '#888'};">
            <div>
              <div class="shift-item-date">${shift?.name || 'Off'}</div>
              <div class="shift-item-time">${assignment.startDate} ${shift ? `(${shift.description})` : ''}</div>
            </div>
            ${assignment.endDate ? `<span style="font-size:0.8rem;color:var(--text-muted);">Until ${assignment.endDate}</span>` : ''}
          </div>
        `;
      }).join('');

      const upcomingEl = document.getElementById('upcomingShiftsList');
      if (upcomingEl) {
        upcomingEl.innerHTML = upcomingHtml || '<p style="color:var(--text-muted);text-align:center;">No upcoming shift changes</p>';
      }
    },

    renderShiftManagement() {
      // Render shift list (left panel)
      const shiftsList = Store.shifts.map(shift => `
        <div class="shift-item" style="border-left-color: ${shift.color}; cursor: pointer;" data-shift-id="${shift.id}">
          <div>
            <strong>${shift.name}</strong>
            <div style="font-size:0.8rem;color:var(--text-muted);">${shift.description}</div>
          </div>
        </div>
      `).join('');

      const shiftsListEl = document.getElementById('shiftsList');
      if (shiftsListEl) shiftsListEl.innerHTML = shiftsList;

      // Render team members (right panel) - draggable
      const assignDate = document.getElementById('shiftAssignDate')?.value || getToday();
      const teamGrid = Store.users.map(user => {
        const currentShift = Store.getUserShift(user.id, assignDate);
        return `
          <div class="shift-team-card" draggable="true" data-user-id="${user.id}">
            <div class="shift-team-card-header">
              <div class="shift-team-card-avatar" style="background: ${user.color};">${getInitials(user.name)}</div>
              <div class="shift-team-card-info">
                <div class="shift-team-card-name">${escapeHtml(user.name)}</div>
                <div class="shift-team-card-role">${getRoleLabel(user.role)}</div>
              </div>
            </div>
            <div class="shift-team-card-status">
              <span class="shift-team-card-badge">${currentShift ? currentShift.name : 'Unassigned'}</span>
            </div>
          </div>
        `;
      }).join('');

      const teamGridEl = document.getElementById('shiftTeamGrid');
      if (teamGridEl) teamGridEl.innerHTML = teamGrid;
    },

    renderCurrentShiftInfo() {
      const currentUser = Store.getCurrentUser();
      const today = getToday();
      const shift = Store.getUserShift(currentUser.id, today);

      const container = document.getElementById('sidebarCurrentShift');
      if (!container) return;

      if (!shift) {
        container.innerHTML = `
          <div style="font-size:0.85rem;color:var(--text-muted);text-align:center;">
            No shift assigned
          </div>
        `;
        return;
      }

      const now = new Date();
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();
      const currentMinutes = currentHour * 60 + currentMinute;
      
      let timeRemaining = 0;
      if (shift.endHour < shift.startHour) {
        // Overnight shift
        if (currentMinutes >= shift.startHour * 60) {
          timeRemaining = (24 * 60) - currentMinutes + (shift.endHour * 60);
        } else {
          timeRemaining = (shift.endHour * 60) - currentMinutes;
        }
      } else {
        timeRemaining = (shift.endHour * 60) - currentMinutes;
      }

      const hoursLeft = Math.floor(timeRemaining / 60);
      const minutesLeft = timeRemaining % 60;

      const currentStatus = Store.getAvailabilityStatus(currentUser.id);
      const statusLabel = currentStatus === 'break'
        ? '☕ On break'
        : currentStatus === 'lunch'
          ? '🍽 At lunch'
          : '✅ Working';

      container.innerHTML = `
        <div style="font-size:0.85rem;">
          <div style="font-weight:600;color:var(--accent);">${shift.name}</div>
          <div style="color:var(--text-sub);font-size:0.75rem;margin-top:4px;">${shift.description}</div>
          <div class="shift-presence-current">${statusLabel}</div>
          ${timeRemaining > 0 ? `
            <div style="margin-top:8px;padding:8px;background:rgba(0,0,0,0.2);border-radius:6px;font-size:0.75rem;">
              ⏱️ ${hoursLeft}h ${minutesLeft}m remaining
            </div>
          ` : ''}
          ${timeRemaining > 0 ? `
            <div class="shift-presence-controls">
              <button class="shift-presence-btn ${currentStatus === 'available' ? 'active' : ''}" data-action="set-availability-status" data-status="available">Working</button>
              <button class="shift-presence-btn ${currentStatus === 'break' ? 'active' : ''}" data-action="set-availability-status" data-status="break">Break</button>
              <button class="shift-presence-btn ${currentStatus === 'lunch' ? 'active' : ''}" data-action="set-availability-status" data-status="lunch">Lunch</button>
            </div>
          ` : ''}
        </div>
      `;
    },

    // Legacy `renderWorkloadView` — the standalone Workload screen has
    // been folded into the unified Team Workspace (Rows mode). We keep
    // this as a thin redirect so any stale caller still works.
    renderWorkloadView() {
      State.teamWorkspace.mode = 'rows';
      Logic.navigateTo('team');
    },

    // Project's team sub-view — reuses project-scoped buckets from
    // computeProjectHealth so the same numbers show across Team
    // Workspace / Project header strip / this sub-view.
    renderProjectTeamView(project) {
      const currentUser = Store.getCurrentUser();
      const projectTeam = project.teamIds || [];
      const teamMembers = projectTeam.map(id => Store.getUser(id)).filter(Boolean);
      const health = this.computeProjectHealth(project.id);
      const todayIso = getToday();
      const projectTasks = Store.items.filter(i => i.pid === project.id && !i.archived);
      const tasksByAssignee = Object.create(null);
      for (const t of projectTasks) {
        if (!t.assigneeId) continue;
        (tasksByAssignee[t.assigneeId] = tasksByAssignee[t.assigneeId] || []).push(t);
      }
      const container = document.getElementById('projectTeamMembersList');
      if (!container) return;

      container.innerHTML = `
        <div class="project-team-summary">
          <strong>${teamMembers.length}</strong> members ·
          <span>${health.pending} pending · ${health.done} done</span>
          ${health.overdue > 0 ? ` · <span style="color:var(--danger);">${health.overdue} overdue</span>` : ''}
          ${health.blocked > 0 ? ` · <span style="color:var(--warning);">${health.blocked} blocked</span>` : ''}
        </div>
        <div class="project-team-cards">
          ${teamMembers.map(member => {
            const b = health.byAssignee[member.id] || { pending: 0, overdue: 0, blocked: 0, done: 0, estimateMin: 0 };
            const memberTasks = tasksByAssignee[member.id] || [];
            const activeTasks = memberTasks.filter(t => !t.done).sort((a, c) => {
              const ao = a.date && a.date < todayIso ? 0 : 1;
              const co = c.date && c.date < todayIso ? 0 : 1;
              if (ao !== co) return ao - co;
              return (a.date || '').localeCompare(c.date || '');
            }).slice(0, 3);
            const activeCount = memberTasks.filter(t => !t.done).length;
            const isYou = member.id === currentUser.id;
            const score = this.computeMemberWorkload(member.id).score;
            return `
              <div class="team-card" data-user-id="${member.id}">
                <div class="team-card-header">
                  <div class="team-avatar" style="background:${member.color}">${getInitials(member.name)}</div>
                  <div class="team-info">
                    <div class="team-name">${escapeHtml(member.name)}${isYou ? ' <span class="team-you-tag">(You)</span>' : ''}</div>
                    <span class="team-role-badge role-${member.role}">${getRoleLabel(member.role)}</span>
                  </div>
                  ${this.renderUtilizationRing(score)}
                </div>
                <div class="team-card-stats">
                  <div class="team-stat"><div class="team-stat-value">${b.pending}</div><div class="team-stat-label">Pending</div></div>
                  <div class="team-stat"><div class="team-stat-value">${b.done}</div><div class="team-stat-label">Done</div></div>
                  <div class="team-stat"><div class="team-stat-value" style="color:${b.overdue > 0 ? 'var(--danger)' : 'inherit'}">${b.overdue}</div><div class="team-stat-label">Overdue</div></div>
                  <div class="team-stat"><div class="team-stat-value">${Math.round(b.estimateMin / 60)}h</div><div class="team-stat-label">Estimate</div></div>
                </div>
                <div class="team-card-tasks">
                  ${activeTasks.map(t => this.renderTeamPreviewTask(t, todayIso)).join('')}
                  ${activeCount > activeTasks.length ? `<button class="team-more-btn" data-user-id="${member.id}">+ ${activeCount - activeTasks.length} more</button>` : ''}
                  ${activeCount === 0 ? '<div class="team-empty-row">No pending tasks on this project</div>' : ''}
                </div>
                <div class="team-card-action">
                  <button class="btn btn-secondary btn-xs view-user-tasks-btn" data-user-id="${member.id}">View Tasks</button>
                  ${!isYou ? `<button class="btn btn-secondary btn-xs delegate-btn" data-user-id="${member.id}">+ Delegate</button>` : ''}
                  ${score >= 80 || b.overdue > 0 ? `<button class="btn btn-primary btn-xs rebalance-btn" data-user-id="${member.id}">⚖️ Rebalance</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    },

    // ============================================================
    //           PROJECT HEALTH + TEAM UTILIZATION STRIPS
    // ============================================================
    renderProjectHealthStrip(project) {
      const host = document.getElementById('projectHealthStrip');
      if (!host) return;
      const health = this.computeProjectHealth(project.id);
      const progress = health.total > 0 ? Math.round((health.done / health.total) * 100) : 0;
      const riskLabel = health.risk === 'red' ? 'At risk' : health.risk === 'amber' ? 'Warning' : 'On track';
      host.innerHTML = `
        <div class="project-health-kpi">
          <div class="project-health-ring" style="background: conic-gradient(${project.color || 'var(--accent)'} ${progress}%, var(--border) 0);">
            <div class="project-health-ring-inner">${progress}%</div>
          </div>
          <div>
            <div class="project-health-kpi-label">Progress</div>
            <div class="project-health-kpi-sub">${health.done} / ${health.total} tasks</div>
          </div>
        </div>
        <div class="project-health-kpi ${health.overdue > 0 ? 'danger' : ''}">
          <div class="project-health-kpi-value">${health.overdue}</div>
          <div class="project-health-kpi-label">Overdue</div>
        </div>
        <div class="project-health-kpi ${health.blocked > 0 ? 'warning' : ''}">
          <div class="project-health-kpi-value">${health.blocked}</div>
          <div class="project-health-kpi-label">Blocked</div>
        </div>
        <div class="project-health-kpi">
          <div class="project-health-kpi-value">${health.dueThisWeek}</div>
          <div class="project-health-kpi-label">Due this week</div>
        </div>
        <div class="project-health-kpi">
          <div class="project-health-kpi-value">${health.velocity}</div>
          <div class="project-health-kpi-label">Completed (7d)</div>
        </div>
        <div class="project-health-kpi project-health-status risk-${health.risk}">
          <div class="project-health-kpi-value">${riskLabel}</div>
          <div class="project-health-kpi-label">Status</div>
        </div>
      `;
    },

    renderProjectTeamUtilization(project) {
      const host = document.getElementById('projectTeamUtilizationStrip');
      if (!host) return;
      // Employees don't see the per-member workload strip — it reveals
      // other people's task counts and utilisation.
      const currentUser = Store.getCurrentUser();
      if (getRoleLevel(currentUser.role) < 2) { host.innerHTML = ''; return; }
      const teamIds = project.teamIds || [];
      if (!teamIds.length) { host.innerHTML = ''; return; }
      const health = this.computeProjectHealth(project.id);
      const cells = teamIds.map(id => {
        const u = Store.getUser(id);
        if (!u) return '';
        const b = health.byAssignee[id] || { pending: 0, overdue: 0 };
        const score = this.computeMemberWorkload(id).score;
        const tone = score >= 80 ? 'danger' : score >= 50 ? 'warning' : 'success';
        return `
          <button class="project-util-cell tone-${tone}" data-user-id="${u.id}" title="${escapeHtml(u.name)}: ${score}% total utilization, ${b.pending} on this project">
            <div class="project-util-cell-avatar" style="background:${u.color}">${getInitials(u.name)}</div>
            <div class="project-util-cell-body">
              <div class="project-util-cell-name">${escapeHtml(u.name.split(' ')[0])}</div>
              <div class="project-util-cell-bar">
                <div class="project-util-cell-fill" style="width:${score}%"></div>
              </div>
              <div class="project-util-cell-meta">${b.pending} tasks${b.overdue ? ' · <span style="color:var(--danger);">' + b.overdue + ' overdue</span>' : ''}</div>
            </div>
          </button>
        `;
      }).join('');
      host.innerHTML = `<div class="project-util-label">Team load on this project</div><div class="project-util-grid">${cells}</div>`;
    },

    renderProjectActivityView(project) {
      const currentUser = Store.getCurrentUser();
      const level = getRoleLevel(currentUser.role);

      // Employees: only activity for tasks they own, created, or were
      // delegated. Leads+ see the full project activity feed.
      const projectTasks = Store.items.filter(i => {
        if (i.pid !== project.id) return false;
        if (level >= 2) return true;
        return i.assigneeId === currentUser.id || i.createdById === currentUser.id;
      });
      const allActivities = [];

      projectTasks.forEach(task => {
        const activities = Store.getActivities(task.id);
        activities.forEach(a => {
          allActivities.push({
            ...a,
            taskId: task.id,
            taskText: task.text
          });
        });
      });
      
      // Sort by date (newest first)
      allActivities.sort((a, b) => b.createdAt - a.createdAt);
      
      const container = document.getElementById('projectActivityTimeline');
      if (!container) return;

      // Group by date
      const grouped = {};
      allActivities.forEach(a => {
        const date = new Date(a.createdAt);
        const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        if (!grouped[dateStr]) grouped[dateStr] = [];
        grouped[dateStr].push(a);
      });

      container.innerHTML = Object.keys(grouped).map(dateStr => {
        const activities = grouped[dateStr];
        return `
          <div style="margin-bottom: 24px;">
            <h4 style="font-weight: 600; margin-bottom: 12px; color: var(--text-sub);">${dateStr}</h4>
            ${activities.map(a => {
              const user = Store.getUser(a.userId);
              const time = new Date(a.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
              return `
                <div style="display: flex; gap: 12px; padding: 12px; margin-bottom: 8px; background: var(--bg-hover); border-radius: 8px;">
                  <div style="min-width: 80px; font-size: 0.85rem; color: var(--text-muted);">${time}</div>
                  <div style="flex: 1;">
                    <div style="font-weight: 600; margin-bottom: 4px;">
                      ${escapeHtml(user?.name || 'Unknown')} ${a.action === 'completed' ? 'marked' : a.action === 'created' ? 'created' : a.action === 'reassigned' ? 'reassigned' : a.action}
                      "${escapeHtml(a.taskText)}"
                      ${a.action === 'completed' ? '✅' : ''}
                    </div>
                    ${a.details ? `<div style="font-size: 0.85rem; color: var(--text-sub);">${escapeHtml(a.details)}</div>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }).join('') || '<div style="text-align: center; padding: 40px; color: var(--text-muted);">No activity yet</div>';
    },

    renderManagerDashboard() {
      const currentUser = Store.getCurrentUser();
      const timeframe = document.getElementById('dashboardTimeframe')?.value || 'week';

      // Overdue callbacks alert — surfaces pending callbacks that
      // outlasted their shift so upper management can't miss them.
      const cbAlert = document.getElementById('dashboardCallbackAlert');
      if (cbAlert) {
        const visible = Store.getVisibleCallbacks(currentUser.id);
        const overdueCbs = visible.filter(c => Store.isCallbackOverdue(c));
        if (overdueCbs.length > 0 && getRoleLevel(currentUser.role) >= 2) {
          const byMember = Object.create(null);
          for (const cb of overdueCbs) (byMember[cb.assigneeId] = byMember[cb.assigneeId] || []).push(cb);
          const summary = Object.keys(byMember).slice(0, 4)
            .map(uid => `${escapeHtml(Store.getUser(uid)?.name || 'Unknown')} (${byMember[uid].length})`).join(' · ');
          const extra = Object.keys(byMember).length > 4 ? ` and ${Object.keys(byMember).length - 4} more` : '';
          cbAlert.classList.add('visible');
          cbAlert.innerHTML = `
            <div class="callback-alert-icon">🚨</div>
            <div class="callback-alert-body">
              <div class="callback-alert-title">${overdueCbs.length} pending callback${overdueCbs.length === 1 ? '' : 's'} not completed after shift</div>
              <div class="callback-alert-sub">${summary}${extra}</div>
            </div>
            <div class="callback-alert-actions">
              <button class="btn btn-primary btn-sm" onclick="Logic.navigateTo('callbacks'); State.callbacksView.status='overdue'; UI.renderCallbacksView();">Review now</button>
            </div>
          `;
        } else {
          cbAlert.classList.remove('visible');
          cbAlert.innerHTML = '';
        }
      }
      
      // Calculate metrics
      const allTasks = Store.items.filter(i => !i.archived);
      const doneTasks = allTasks.filter(i => i.done);
      const completionRate = allTasks.length > 0 ? Math.round((doneTasks.length / allTasks.length) * 100) : 0;
      
      const overdue = allTasks.filter(i => !i.done && i.date && i.date < getToday()).length;
      
      // Team capacity
      const teamMembers = Store.users;
      const totalCapacity = teamMembers.length * 20;
      const totalTasks = allTasks.filter(i => !i.done).length;
      const capacityPercent = Math.round((totalTasks / totalCapacity) * 100);
      
      // Update summary cards
      document.getElementById('dashboardCompletionRate').textContent = completionRate + '%';
      document.getElementById('dashboardOverdue').textContent = overdue;
      document.getElementById('dashboardCapacity').textContent = capacityPercent + '%';

      // Upper-management live break/lunch coverage.
      const liveSummary = Store.getLiveShiftAvailabilitySummary(getToday());
      const breakCountEl = document.getElementById('dashboardBreakCount');
      const lunchCountEl = document.getElementById('dashboardLunchCount');
      const breakLunchSubEl = document.getElementById('dashboardBreakLunchSub');
      if (breakCountEl) breakCountEl.textContent = String(liveSummary.breakCount);
      if (lunchCountEl) lunchCountEl.textContent = String(liveSummary.lunchCount);
      if (breakLunchSubEl) {
        breakLunchSubEl.textContent = `${liveSummary.onShift} currently on shift`;
      }
      
      // Project status
      const projects = Store.projects.filter(p => p.privacy === 'team' || p.createdById === currentUser.id);
      const projectStatus = projects.map(p => {
        const projectTasks = Store.items.filter(i => i.pid === p.id && !i.archived);
        const done = projectTasks.filter(i => i.done).length;
        const total = projectTasks.length;
        const progress = total > 0 ? Math.round((done / total) * 100) : 0;
        const projectOverdue = projectTasks.filter(i => !i.done && i.date && i.date < getToday()).length;
        return { project: p, progress, overdue: projectOverdue, total };
      });
      
      const projectStatusEl = document.getElementById('projectStatusList');
      if (projectStatusEl) {
        projectStatusEl.innerHTML = projectStatus.map(p => `
          <div style="padding: 16px; margin-bottom: 12px; background: var(--bg-card); border: 1px solid var(--border); border-radius: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div>
                <div style="font-weight: 600;">${p.project.icon} ${escapeHtml(p.project.name)}</div>
                <div style="font-size: 0.85rem; color: var(--text-sub);">${p.progress}% complete</div>
              </div>
              <div style="display: flex; align-items: center; gap: 12px;">
                <div style="width: 100px; height: 8px; background: var(--bg-hover); border-radius: 4px; overflow: hidden;">
                  <div style="width: ${p.progress}%; height: 100%; background: var(--accent);"></div>
                </div>
                <span style="font-size: 0.85rem;">${p.overdue} ${p.overdue === 1 ? 'overdue' : 'overdue'}</span>
              </div>
            </div>
          </div>
        `).join('');
      }
    },

    // ========== ESCALATIONS & APPROVALS RENDERING ==========
    renderEscalationsView() {
      const currentUser = Store.getCurrentUser();
      const filter = State.escalationFilter;
      
      // Update filter buttons
      document.querySelectorAll('#escalationFilterBar .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
      });
      
      // Get escalations based on filter
      let escalations = [];
      if (filter === 'pending') {
        escalations = Store.getPendingEscalations(currentUser.id);
      } else if (filter === 'sent') {
        escalations = Store.getSentEscalations(currentUser.id);
      } else if (filter === 'approved') {
        escalations = Store.escalations.filter(e => 
          (e.toUserId === currentUser.id || e.fromUserId === currentUser.id) && e.status === 'approved'
        );
      } else if (filter === 'rejected') {
        escalations = Store.escalations.filter(e => 
          (e.toUserId === currentUser.id || e.fromUserId === currentUser.id) && e.status === 'rejected'
        );
      }
      
      // Update stats
      const stats = Store.getEscalationStats(currentUser.id);
      document.getElementById('escalationUrgent').textContent = stats.urgent;
      document.getElementById('escalationPending').textContent = stats.pending;
      document.getElementById('escalationApprovedToday').textContent = stats.approvedToday;
      document.getElementById('escalationAvgResponse').textContent = stats.avgResponseTime;
      
      // Render escalations
      const container = document.getElementById('escalationsContainer');
      if (!container) return;
      
      if (escalations.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">📭</div>
            <div class="empty-state-text">No ${filter} escalations</div>
          </div>
        `;
        return;
      }
      
      container.innerHTML = escalations.map(e => {
        const item = Store.items.find(i => i.id === e.itemId);
        const fromUser = Store.getUser(e.fromUserId);
        const toUser = Store.getUser(e.toUserId);
        const project = item?.pid ? Store.getProject(item.pid) : null;
        const timeAgo = this.formatTimeAgo(e.createdAt);
        
        const actionLabels = {
          approve: '✅ Approval Required',
          review: '👀 Review & Feedback',
          decision: '🤔 Decision Needed',
          signoff: '✍️ Sign-off Required'
        };
        
        const statusBadge = e.status === 'pending' 
          ? '<span class="escalation-badge pending">Pending</span>'
          : e.status === 'approved'
          ? '<span class="escalation-badge approved">Approved</span>'
          : '<span class="escalation-badge rejected">Rejected</span>';
        
        return `
          <div class="escalation-card ${e.priority}">
            <div class="escalation-header">
              <div class="escalation-task-name">${escapeHtml(item?.text || 'Unknown Task')}</div>
              ${statusBadge}
            </div>
            <div class="escalation-meta">
              <div class="escalation-meta-item">
                <span>📤</span>
                <span>From: ${escapeHtml(fromUser?.name || 'Unknown')}</span>
              </div>
              <div class="escalation-meta-item">
                <span>📥</span>
                <span>To: ${escapeHtml(toUser?.name || 'Unknown')}</span>
              </div>
              <div class="escalation-meta-item">
                <span>🏷️</span>
                <span>${actionLabels[e.action] || e.action}</span>
              </div>
              <div class="escalation-meta-item">
                <span>⏰</span>
                <span>${timeAgo}</span>
              </div>
              ${project ? `
                <div class="escalation-meta-item">
                  <span>${project.icon}</span>
                  <span>${escapeHtml(project.name)}</span>
                </div>
              ` : ''}
            </div>
            ${e.reason ? `
              <div class="escalation-reason">
                "${escapeHtml(e.reason)}"
              </div>
            ` : ''}
            ${e.status === 'pending' && e.toUserId === currentUser.id ? `
              <div class="escalation-actions">
                <button class="btn btn-secondary btn-sm" data-action="view-task" data-id="${e.itemId}">View Task</button>
                <button class="btn btn-danger btn-sm" data-action="reject-escalation" data-escalation-id="${e.id}">❌ Reject</button>
                <button class="btn btn-primary btn-sm" data-action="approve-escalation" data-escalation-id="${e.id}">✅ Approve</button>
              </div>
            ` : e.resolution ? `
              <div class="escalation-reason" style="border-left-color: ${e.status === 'approved' ? 'var(--success)' : 'var(--danger)'};">
                Resolution: "${escapeHtml(e.resolution)}"
              </div>
            ` : ''}
          </div>
        `;
      }).join('');
    },

    renderPriorityQueueView() {
      const currentUser = Store.getCurrentUser();
      const { critical, urgent, review, highPriority } = Store.getPriorityQueueTasks(currentUser.id);
      
      // Update counts
      document.getElementById('criticalCount').textContent = critical.length;
      document.getElementById('urgentCount').textContent = urgent.length;
      document.getElementById('reviewCount').textContent = review.length;
      document.getElementById('highPriorityCount').textContent = highPriority.length;
      
      // Render each section
      this.renderPrioritySection('criticalTasks', critical, 'No critical tasks');
      this.renderPrioritySection('urgentTasks', urgent, 'No urgent tasks');
      this.renderPrioritySection('reviewTasks', review, 'No tasks awaiting review');
      this.renderPrioritySection('highPriorityTasks', highPriority, 'No high priority tasks due this week');
    },

    renderPrioritySection(containerId, tasks, emptyMessage) {
      const container = document.getElementById(containerId);
      if (!container) return;
      
      if (tasks.length === 0) {
        container.innerHTML = `<div class="priority-empty">${emptyMessage}</div>`;
        return;
      }
      
      container.innerHTML = tasks.map(task => {
        const assignee = Store.getUser(task.assigneeId);
        const project = task.pid ? Store.getProject(task.pid) : null;
        const escalation = task._escalation;
        
        return `
          <div class="priority-task-item" data-id="${task.id}">
            <div class="priority-task-checkbox" data-id="${task.id}"></div>
            <div class="priority-task-info">
              <div class="priority-task-name">${escapeHtml(task.text)}</div>
              <div class="priority-task-meta">
                ${assignee ? `<span>👤 ${escapeHtml(assignee.name)}</span>` : ''}
                ${project ? `<span>${project.icon} ${escapeHtml(project.name)}</span>` : ''}
                ${task.date ? `<span>📅 ${task.date}</span>` : ''}
                ${escalation ? `<span>🚨 Escalated</span>` : ''}
              </div>
            </div>
            <div class="priority-task-actions">
              <button class="btn btn-secondary btn-xs" data-action="details" data-id="${task.id}">View</button>
              ${escalation ? `
                <button class="btn btn-primary btn-xs" data-action="approve-escalation" data-escalation-id="${escalation.id}">Approve</button>
              ` : `
                <button class="btn btn-primary btn-xs" data-action="mark-done" data-id="${task.id}">Done</button>
              `}
            </div>
          </div>
        `;
      }).join('');
    },

    renderEscalateModal() {
      const currentUser = Store.getCurrentUser();
      
      // Populate task select
      const taskSelect = document.getElementById('escalateTaskSelect');
      const myTasks = Store.items.filter(i => 
        (i.assigneeId === currentUser.id || i.createdById === currentUser.id) && 
        !i.done && !i.archived
      );
      
      taskSelect.innerHTML = `
        <option value="">Choose a task...</option>
        ${myTasks.map(t => `<option value="${t.id}">${escapeHtml(t.text)}</option>`).join('')}
      `;
      
      // Populate reviewer select (upper management and managers)
      const toSelect = document.getElementById('escalateToSelect');
      const reviewers = Store.users.filter(u => 
        u.id !== currentUser.id && getRoleLevel(u.role) >= 3
      );
      
      toSelect.innerHTML = `
        <option value="">Choose reviewer...</option>
        ${reviewers.map(u => `<option value="${u.id}">${escapeHtml(u.name)} (${getRoleLabel(u.role)})</option>`).join('')}
      `;
    },

    // Quick Actions Menu
    showQuickActionsMenu(taskId, x, y) {
      const menu = document.getElementById('quickActionsMenu');
      if (!menu) return;
      
      State.quickActionsTarget = taskId;
      
      // Position the menu
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
      menu.style.display = 'block';
      
      // Ensure menu is visible within viewport
      const rect = menu.getBoundingClientRect();
      if (rect.right > window.innerWidth) {
        menu.style.left = `${x - rect.width}px`;
      }
      if (rect.bottom > window.innerHeight) {
        menu.style.top = `${y - rect.height}px`;
      }
    },

    hideQuickActionsMenu() {
      const menu = document.getElementById('quickActionsMenu');
      if (menu) menu.style.display = 'none';
      
      // Also hide submenus
      const submenus = document.querySelectorAll('.quick-submenu');
      submenus.forEach(sm => sm.style.display = 'none');
      
      State.quickActionsTarget = null;
    },

    showQuickSubmenu(submenuId, x, y) {
      const submenu = document.getElementById(submenuId);
      if (!submenu) return;
      
      submenu.style.left = `${x}px`;
      submenu.style.top = `${y}px`;
      submenu.style.display = 'block';
      
      // Populate content
      if (submenuId === 'quickReassignMenu') {
        const currentUser = Store.getCurrentUser();
        const delegable = Store.getDelegableUsers(currentUser.id);
        document.getElementById('quickReassignList').innerHTML = delegable.map(u => `
          <button class="quick-submenu-item" data-user-id="${u.id}">
            <span class="assignee-avatar" style="background:${u.color};width:20px;height:20px;font-size:0.6rem;">${getInitials(u.name)}</span>
            ${escapeHtml(u.name)}
          </button>
        `).join('');
      } else if (submenuId === 'quickProjectMenu') {
        const currentUser = Store.getCurrentUser();
        const projects = Store.getVisibleProjects(currentUser.id);
        document.getElementById('quickProjectList').innerHTML = `
          <button class="quick-submenu-item" data-project-id="">📭 No Project</button>
          ${projects.map(p => `
            <button class="quick-submenu-item" data-project-id="${p.id}">${p.icon} ${escapeHtml(p.name)}</button>
          `).join('')}
        `;
      }
    },

    // Saved Filters (merged: one implementation with rich emoji-labeled criteria pills)
    renderSavedFilters() {
      const currentUser = Store.getCurrentUser();
      const filters = Store.getSavedFilters(currentUser.id);
      const container = document.getElementById('savedFiltersList');

      if (!container) return;

      if (filters.length === 0) {
        container.innerHTML = `
          <div style="text-align: center; padding: 40px; color: var(--text-muted);">
            <div style="font-size: 2rem; margin-bottom: 12px;">💾</div>
            <div>No saved filters yet</div>
            <div style="font-size: 0.85rem; margin-top: 8px;">Use Advanced Search to create and save filters</div>
          </div>
        `;
        return;
      }

      container.innerHTML = filters.map(f => {
        const c = f.criteria || {};
        const labels = [];
        if (c.text) labels.push(`📝 "${escapeHtml(c.text)}"`);
        if (c.keywords) labels.push(`🔤 ${escapeHtml(c.keywords)}`);
        if (c.assigneeId) labels.push(`👤 ${escapeHtml(Store.getUser(c.assigneeId)?.name || 'Unknown')}`);
        if (c.createdById) labels.push(`✍️ ${escapeHtml(Store.getUser(c.createdById)?.name || 'Unknown')}`);
        if (c.priority) labels.push(`${c.priority === 'high' ? '🔴' : c.priority === 'medium' ? '🟡' : '🟢'} ${c.priority}`);
        if (c.status) labels.push(`📊 ${c.status}`);
        if (c.projectId) labels.push(`📁 ${escapeHtml(Store.getProject(c.projectId)?.name || 'Unknown')}`);
        if (c.dateFrom || c.dateTo) labels.push(`📅 ${c.dateFrom || '?'} → ${c.dateTo || '?'}`);
        if (c.includeCompleted) labels.push(`✅ incl. completed`);
        const criteriaHtml = labels.length ? labels.join(' • ') : '<span style="opacity:0.6;">No criteria</span>';

        return `
          <div class="saved-filter-item" data-filter-id="${f.id}">
            <div>
              <div class="saved-filter-name">⭐ ${escapeHtml(f.name)}</div>
              <div class="saved-filter-criteria">${criteriaHtml}</div>
            </div>
            <div class="saved-filter-actions">
              <button class="btn btn-primary btn-xs" data-action="apply-filter" data-filter-id="${f.id}">Apply</button>
              <button class="btn btn-danger btn-xs" data-action="delete-filter" data-filter-id="${f.id}">🗑</button>
            </div>
          </div>
        `;
      }).join('');
    },

    updateEscalationCounts() {
      const currentUser = Store.getCurrentUser();
      const pending = Store.getPendingEscalations(currentUser.id);
      const sent = Store.getSentEscalations(currentUser.id).filter(e => e.status === 'pending');
      
      const pendingEl = document.getElementById('count-escalations-pending');
      const sentEl = document.getElementById('count-escalations-sent');
      const urgentBadge = document.getElementById('escalations-urgent');
      
      if (pendingEl) pendingEl.textContent = pending.length;
      if (sentEl) sentEl.textContent = sent.length;
      
      // Show urgent badge if there are urgent escalations
      const urgentCount = pending.filter(e => e.priority === 'urgent').length;
      if (urgentBadge) {
        urgentBadge.style.display = urgentCount > 0 ? 'inline' : 'none';
      }
      
      // Priority queue count
      const { critical, urgent, review, highPriority } = Store.getPriorityQueueTasks(currentUser.id);
      const priorityQueueEl = document.getElementById('count-priority-queue');
      if (priorityQueueEl) {
        priorityQueueEl.textContent = critical.length + urgent.length + review.length;
      }
    }
  };

  // ========== CONTROLLER LOGIC ==========
  const Logic = {
    init() {
      Store.load();
      // Restore persisted Team Workspace preferences (mode/timelineRange/sort)
      // so reopening the app lands back in the same mode without losing state.
      const tw = Store.settings?.teamWorkspace;
      if (tw && State.teamWorkspace) {
        if (tw.mode && ['cards','rows','timeline','matrix'].includes(tw.mode)) State.teamWorkspace.mode = tw.mode;
        if (tw.timelineRange) State.teamWorkspace.timelineRange = tw.timelineRange;
        if (tw.rowsSortBy) State.teamWorkspace.rowsSortBy = tw.rowsSortBy;
        if (tw.rowsSortDir) State.teamWorkspace.rowsSortDir = tw.rowsSortDir;
      }
      // Same for the Shift Workspace.
      const sw = Store.settings?.shiftWorkspace;
      if (sw && State.shiftWorkspace) {
        if (sw.mode && ['day','week','coverage'].includes(sw.mode)) State.shiftWorkspace.mode = sw.mode;
        if (sw.date) State.shiftWorkspace.date = sw.date;
        if (sw.weekStart) State.shiftWorkspace.weekStart = sw.weekStart;
      }
      document.documentElement.setAttribute('data-theme', Store.settings.theme || 'dark');
      UI.updateCurrentUserDisplay();
      UI.renderAssigneeSelects();
      UI.renderProjectSelects();
      UI.renderTeamSelects();
      UI.renderTemplates();
      this.setupEventListeners();
      this.route();
      // Light accessibility hardening for critical controls.
      document.getElementById('searchInput')?.setAttribute('aria-label', 'Search tasks');
      document.getElementById('taskInput')?.setAttribute('aria-label', 'Task title');
      document.getElementById('projectTaskInput')?.setAttribute('aria-label', 'Project task title');

      // Flush any pending debounced writes before the page unloads.
      window.addEventListener('beforeunload', () => { try { Store.flush(); } catch (e) {} });
      // Also flush when the tab becomes hidden (more reliable on mobile/Safari).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') { try { Store.flush(); } catch (e) {} }
      });
      EventBus?.emit('app:initialized', { at: Date.now() });
    },

    route() {
      // Legacy "workload" route redirects into the unified Team Workspace
      // (Rows mode preserves the old list-based layout).
      if (State.currentView === 'workload') {
        State.currentView = 'team';
        State.teamWorkspace.mode = 'rows';
      }

      // Defensive role guard: even if saved state restores employees to
      // a manager-only view on refresh, send them back to My Tasks.
      const _cu = Store.getCurrentUser();
      const _level = _cu ? getRoleLevel(_cu.role) : 1;
      if (_level < 2 && ['team', 'workload', 'dashboard'].includes(State.currentView)) {
        State.currentView = 'tasks';
        State.currentFilter = 'my';
      }
      if (State.currentView === 'userTasks' && _level < 2 && State.viewingUserId !== _cu?.id) {
        State.currentView = 'tasks';
        State.currentFilter = 'my';
      }

      const view = State.currentView;
      document.getElementById('viewTasks').classList.toggle('hidden', view !== 'tasks');
      document.getElementById('viewTeam').classList.toggle('hidden', view !== 'team');
      document.getElementById('viewUserTasks').classList.toggle('hidden', view !== 'userTasks');
      document.getElementById('viewProject').classList.toggle('hidden', view !== 'project');
      document.getElementById('viewSettings').classList.toggle('hidden', view !== 'settings');
      document.getElementById('viewDelegations').classList.toggle('hidden', view !== 'delegations');
      document.getElementById('viewShifts').classList.toggle('hidden', view !== 'shifts');
      document.getElementById('viewShiftSchedule').classList.toggle('hidden', view !== 'shiftSchedule');
      // Legacy Workload view is now an empty shell; keep hidden.
      const wlEl = document.getElementById('viewWorkload');
      if (wlEl) wlEl.classList.add('hidden');
      document.getElementById('viewDashboard').classList.toggle('hidden', view !== 'dashboard');
      document.getElementById('viewEscalations')?.classList.toggle('hidden', view !== 'escalations');
      document.getElementById('viewPriorityQueue')?.classList.toggle('hidden', view !== 'priorityQueue');
      document.getElementById('viewCallbacks')?.classList.toggle('hidden', view !== 'callbacks');
      document.getElementById('viewNotes')?.classList.toggle('hidden', view !== 'notes');

      UI.renderAssigneeSelects();
      UI.renderProjectSelects();
      UI.renderTeamSelects();

      // Redirect employees away from shift board before rendering.
      if (view === 'shifts') {
        const currentUser = Store.getCurrentUser();
        if (getRoleLevel(currentUser.role) < 2) {
          this.navigateTo('shiftSchedule');
          return;
        }
      }

      this.routeView();

      UI.renderSidebar();
      UI.renderDelegationsSidebar();
      UI.renderCurrentShiftInfo();
      UI.updateCounts();
      UI.updateStats();
      UI.renderNotifications();
      UI.updateEscalationCounts();
      UI.renderCallbackSidebarBadge();
      EventBus?.emit('route:rendered', { view: State.currentView });
    },

    // Re-renders only the active view body (no sidebar/counts/notifications).
    // Use for filter/search/sort changes that don't affect global counts.
    routeView() {
      const perfStart = performance.now();
      const view = State.currentView;
      if (view === 'tasks') this.renderTasksPage();
      else if (view === 'team') UI.renderTeamView();
      else if (view === 'userTasks') this.renderUserTasksPage();
      else if (view === 'project') this.renderProjectPage();
      else if (view === 'settings') this.renderSettingsPage();
      else if (view === 'delegations') this.renderDelegationsPage();
      else if (view === 'shifts') {
        UI.renderShiftBoard(State.shiftWorkspace.date || getToday());
      }
      else if (view === 'shiftSchedule') UI.renderMySchedule();
      else if (view === 'workload') { UI.renderTeamView(); }
      else if (view === 'dashboard') UI.renderManagerDashboard();
      else if (view === 'escalations') UI.renderEscalationsView();
      else if (view === 'priorityQueue') UI.renderPriorityQueueView();
      else if (view === 'callbacks') UI.renderCallbacksView();
      else if (view === 'notes') this.renderNotesPage();
      const elapsedMs = Math.round((performance.now() - perfStart) * 10) / 10;
      EventBus?.emit('route:viewRendered', { view, elapsedMs });
    },

    renderDelegationsPage() {
      const filter = State.currentFilter === 'incoming' ? 'incoming' : 'outgoing';
      
      document.getElementById('delegationsTitle').textContent = filter === 'incoming' 
        ? '📥 Delegated to Me' 
        : '📤 Delegated by Me';

      document.querySelectorAll('#delegationFilterBar .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
      });

      // Show/hide sub-filter bar and input form based on filter
      const subFilterBar = document.getElementById('delegationSubFilterBar');
      const inputRow = document.getElementById('delegationInputRow');
      const sortSelect = document.getElementById('delegationSortBy');
      
      if (subFilterBar) {
        subFilterBar.style.display = filter === 'outgoing' ? 'flex' : 'none';
        
        // Update sub-filter buttons
        document.querySelectorAll('#delegationSubFilterBar .filter-btn').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.subfilter === State.delegationSubFilter);
        });
        
        // Update sort select
        if (sortSelect) {
          sortSelect.value = State.delegationSortBy;
        }
      }
      
      if (inputRow) {
        inputRow.style.display = filter === 'outgoing' ? 'flex' : 'none';
      }

      // Update table headers based on filter
      const tableHeaders = document.querySelector('#delegationTable thead tr');
      if (tableHeaders) {
        if (filter === 'incoming') {
          // For incoming, we show grouped view with different columns
          tableHeaders.innerHTML = `
            <th>Task</th>
            <th>Due Date</th>
            <th>Status</th>
            <th>Progress</th>
            <th>Last Updated</th>
            <th>Actions</th>
          `;
        } else {
          // For outgoing, show standard columns
          tableHeaders.innerHTML = `
            <th>Task</th>
            <th>To/From</th>
            <th>Due Date</th>
            <th>Status</th>
            <th>Progress</th>
            <th>Last Updated</th>
            <th>Actions</th>
          `;
        }
      }

      // Populate delegation input selects
      if (filter === 'outgoing') {
        this.populateDelegationInputs();
      }

      UI.renderDelegationMetrics();
      UI.renderDelegationTable(filter);
    },

    populateDelegationInputs() {
      const currentUser = Store.getCurrentUser();
      const delegable = Store.getDelegableUsers(currentUser.id);
      const projects = Store.getVisibleProjects(currentUser.id);

      const assigneeSelect = document.getElementById('delegationInputAssignee');
      if (assigneeSelect) {
        assigneeSelect.innerHTML = `
          <option value="">Assign to...</option>
          ${delegable.filter(u => u.id !== currentUser.id).map(u => 
            `<option value="${u.id}">${getInitials(u.name)} ${escapeHtml(u.name)}</option>`
          ).join('')}
        `;
      }

      const projectSelect = document.getElementById('delegationInputProject');
      if (projectSelect) {
        projectSelect.innerHTML = `
          <option value="">No Project</option>
          ${projects.map(p => 
            `<option value="${p.id}">${p.icon} ${escapeHtml(p.name)}</option>`
          ).join('')}
        `;
      }
    },

    renderTasksPage() {
      const filter = State.currentFilter;
      const titles = {
        all: '📋 All Tasks',
        my: '👤 My Tasks',
        team: '👥 Team Tasks',
        delegated: '📤 Delegated by Me',
        today: '☀️ Today',
        week: '📅 This Week',
        overdue: '⚠️ Overdue',
        done: '✅ Completed'
      };
      
      let pageTitle = titles[filter] || 'Tasks';
      
      // Show if advanced search is active
      if (Object.keys(State.advancedSearchCriteria).some(k => State.advancedSearchCriteria[k])) {
        pageTitle = '🔎 Search Results';
      }
      
      document.getElementById('pageTitle').textContent = pageTitle;

      document.querySelectorAll('#filterBar .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
      });

      let items;
      if (Object.keys(State.advancedSearchCriteria).some(k => State.advancedSearchCriteria[k])) {
        items = Store.advancedSearch(State.advancedSearchCriteria);
      } else {
        items = UI.getFilteredItems(filter);
      }
      if (window.CRMDomain?.tasks && State.searchQuery) {
        items = window.CRMDomain.tasks.searchTasks(items, State.searchQuery);
      }
      
      const container = document.getElementById('tasksContainer');
      const useSkeleton = !!(window.CRMUIModule?.renderSkeleton && items.length > 220 && State.viewMode === 'list');
      if (useSkeleton) {
        window.CRMUIModule.renderSkeleton(container, 5);
      }

      if (State.viewMode === 'board' && (filter === 'week' || filter === 'all')) {
        UI.renderBoardView(container, items);
      } else if (State.viewMode === 'schedule' && filter === 'today') {
        UI.renderScheduleView(container, items);
      } else if (State.viewMode === 'calendar') {
        UI.renderCalendarView(container, items);
      } else {
        if (useSkeleton) requestAnimationFrame(() => UI.renderListView(container, items));
        else UI.renderListView(container, items);
      }
    },

    renderUserTasksPage() {
      const user = Store.getUser(State.viewingUserId);
      if (!user) return this.navigateTo('team');

      document.getElementById('userTasksTitle').innerHTML = `
        <span class="assignee-avatar" style="background:${user.color};width:32px;height:32px;font-size:0.9rem;border-radius:8px;">${getInitials(user.name)}</span>
        ${escapeHtml(user.name)}'s Tasks
      `;

      document.querySelectorAll('#userFilterBar .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === State.userTasksFilter);
      });

      const items = UI.getFilteredItems(State.userTasksFilter, null, user.id);
      UI.renderListView(document.getElementById('userTasksContainer'), items);
    },

    renderProjectPage() {
      const project = Store.getProject(State.currentProjectId);
      if (!project) return this.navigateTo('tasks', 'all');

      const currentUser = Store.getCurrentUser();

      // Access guard: if the user can't see the project (e.g. a lead-only
      // project opened by a direct link or stale state), bounce them back
      // to their workspace with a toast.
      if (!Store.canAccessProject(currentUser.id, project)) {
        UI.showToast(`You don't have access to "${project.name}"`);
        return this.navigateTo('tasks', 'my');
      }

      document.getElementById('projectTitle').textContent = `${project.icon} ${project.name}`;
      if (window.CRMDomain?.projects) {
        const health = window.CRMDomain.projects.getProjectHealth(Store, project.id);
        document.getElementById('projectTitle').title = `Progress ${health.progress}% · ${health.overdue} overdue`;
      }

      // Show/hide edit button based on permissions
      const canEdit = canManageProject(currentUser, project);
      document.getElementById('editProjectBtn').classList.toggle('hidden', !canEdit);
      document.getElementById('deleteProjectBtn').classList.toggle('hidden', !canEdit);

      UI.renderProjectTeamInfo(project);
      UI.renderProjectHealthStrip(project);
      UI.renderProjectTeamUtilization(project);

      document.querySelectorAll('#projectFilterBar .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === State.currentProjectFilter);
      });

      // Employees can't view the project Team mode (shows other members' workloads).
      if (State.viewMode === 'team' && getRoleLevel(currentUser.role) < 2) {
        State.viewMode = 'list';
      }

      // Show/hide views based on mode
      const tasksContainer = document.getElementById('projectTasksContainer');
      const teamView = document.getElementById('projectTeamView');
      const activityView = document.getElementById('projectActivityView');
      
      tasksContainer.classList.toggle('hidden', State.viewMode === 'team' || State.viewMode === 'activity');
      if (teamView) teamView.classList.toggle('hidden', State.viewMode !== 'team');
      if (activityView) activityView.classList.toggle('hidden', State.viewMode !== 'activity');

      if (State.viewMode === 'team') {
        UI.renderProjectTeamView(project);
      } else if (State.viewMode === 'activity') {
        UI.renderProjectActivityView(project);
      } else {
        // Populate assignee filter + preserve selection. For employees we
        // hide this filter entirely — they already only see their own
        // tasks, so filtering by other people would return empty lists
        // and imply those members' tasks are visible.
        const assigneeFilter = document.getElementById('projectAssigneeFilter');
        const isEmployee = getRoleLevel(currentUser.role) < 2;
        if (assigneeFilter) {
          assigneeFilter.classList.toggle('hidden', isEmployee);
          if (!isEmployee) {
            const projectTeam = project.teamIds || [];
            const teamMembers = projectTeam.map(id => Store.getUser(id)).filter(Boolean);
            assigneeFilter.innerHTML = '<option value="">All Assignees</option>' +
              teamMembers.map(u => `<option value="${u.id}">${escapeHtml(u.name)}</option>`).join('');
            assigneeFilter.value = State.projectAssigneeFilter || '';
          } else {
            // Reset any stale filter so the employee's view always reflects
            // "my tasks only" with no hidden filter lingering from an admin
            // session on the same device.
            State.projectAssigneeFilter = '';
          }
        }
        const sortBy = document.getElementById('projectSortBy');
        if (sortBy) sortBy.value = State.projectSortBy || '';

        let items = UI.getFilteredItems(State.currentProjectFilter, project.id);

        // Apply assignee filter — works in every view mode now (was list-only)
        if (State.projectAssigneeFilter) {
          items = items.filter(i => i.assigneeId === State.projectAssigneeFilter);
        }

        // Apply sort — works in every view mode now (was list-only)
        switch (State.projectSortBy) {
          case 'due-date':
            items = items.slice().sort((a, b) => {
              if (!a.date && !b.date) return 0;
              if (!a.date) return 1;
              if (!b.date) return -1;
              return a.date.localeCompare(b.date);
            });
            break;
          case 'priority': {
            const po = { high: 0, medium: 1, low: 2 };
            items = items.slice().sort((a, b) => (po[a.priority] ?? 2) - (po[b.priority] ?? 2));
            break;
          }
          case 'assignee':
            items = items.slice().sort((a, b) => {
              const aName = Store.getUser(a.assigneeId)?.name || '';
              const bName = Store.getUser(b.assigneeId)?.name || '';
              return aName.localeCompare(bName);
            });
            break;
          case 'status': {
            const so = { 'todo': 0, 'in-progress': 1, 'in-review': 2, 'testing': 3, 'blocked': 4, 'done': 5 };
            items = items.slice().sort((a, b) => (so[a.status] ?? 0) - (so[b.status] ?? 0));
            break;
          }
        }

        const container = document.getElementById('projectTasksContainer');

        if (State.viewMode === 'board') {
          UI.renderBoardView(container, items);
        } else if (State.viewMode === 'schedule') {
          UI.renderScheduleView(container, items);
        } else if (State.viewMode === 'calendar') {
          UI.renderCalendarView(container, items);
        } else {
          UI.renderListView(container, items);
        }
      }
    },

    renderSettingsPage() {
      document.getElementById('settingStartHour').value = Store.settings.startHour;
      document.getElementById('settingEndHour').value = Store.settings.endHour;
      document.getElementById('settingTheme').value = Store.settings.theme || 'dark';

      const toggle = document.getElementById('toggleShowAllTasks');
      toggle.classList.toggle('active', Store.settings.showAllProjectTasks);
    },

    renderNotesPage() {
      const notebooks = (Store.notesNotebooks || []).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const notebookList = document.getElementById('notesNotebookList');
      const pageList = document.getElementById('notesPageList');
      const pageTitle = document.getElementById('notesPageTitle');
      const editor = document.getElementById('notesEditor');
      const notebookNameEl = document.getElementById('notesCurrentNotebookName');

      if (!notebookList || !pageList || !pageTitle || !editor || !notebookNameEl) return;

      if (!notebooks.length) {
        const cu = Store.getCurrentUser();
        const created = Store.createNotebook('My Notebook', cu?.id || Store.currentUserId);
        State.notesNotebookId = created.notebook.id;
        State.notesPageId = created.firstPage.id;
      }

      const activeNotebook = Store.getNotebook(State.notesNotebookId) || Store.notesNotebooks[0];
      if (!activeNotebook) return;
      State.notesNotebookId = activeNotebook.id;
      activeNotebook.pages = activeNotebook.pages || [];

      if (!activeNotebook.pages.length) {
        const p = Store.createNotebookPage(activeNotebook.id, 'Untitled');
        State.notesPageId = p?.id || null;
      }

      const activePage = Store.getPage(activeNotebook.id, State.notesPageId) || activeNotebook.pages[0];
      if (activePage) State.notesPageId = activePage.id;

      notebookList.innerHTML = notebooks.map(nb => `
        <button class="notes-book-item ${nb.id === activeNotebook.id ? 'active' : ''}" data-action="notes-open-notebook" data-notebook-id="${nb.id}">
          <span class="notes-book-icon">${nb.icon || '📘'}</span>
          <span class="notes-book-name">${escapeHtml(nb.name || 'Untitled')}</span>
          <span class="notes-book-count">${(nb.pages || []).length}</span>
        </button>
      `).join('');

      notebookNameEl.textContent = `${activeNotebook.icon || '📘'} ${activeNotebook.name || 'Untitled Notebook'}`;

      pageList.innerHTML = (activeNotebook.pages || []).map(p => `
        <button class="notes-page-item ${p.id === State.notesPageId ? 'active' : ''}" data-action="notes-open-page" data-page-id="${p.id}">
          <span class="notes-page-item-title">${escapeHtml(p.title || 'Untitled')}</span>
          <span class="notes-page-item-date">${new Date(p.updatedAt || p.createdAt || Date.now()).toLocaleDateString()}</span>
        </button>
      `).join('');

      if (activePage) {
        pageTitle.value = activePage.title || '';
        editor.innerHTML = activePage.content || '<p></p>';
      } else {
        pageTitle.value = '';
        editor.innerHTML = '<p></p>';
      }

      UI.renderNotesSidebar();
    },

    navigateTo(view, filter = null, extra = null) {
      // Role-based route guard: employees can't enter manager-only
      // surfaces. Silently redirect them back to their workspace.
      const currentUser = Store.getCurrentUser();
      const level = currentUser ? getRoleLevel(currentUser.role) : 1;
      const managerOnly = new Set(['team', 'workload', 'dashboard']);
      if (managerOnly.has(view) && level < 2) {
        UI.showToast?.("This section is for team leads and managers");
        view = 'tasks';
        filter = filter || 'my';
      }
      // userTasks: employees can only view their own; upper/manager can view anyone;
      // leads can view their own + direct reports (hierarchical).
      if (view === 'userTasks' && extra) {
        if (level < 2 && extra !== currentUser.id) {
          UI.showToast?.("You can only view your own tasks");
          view = 'tasks'; filter = 'my'; extra = null;
        } else if (level < 4 && extra !== currentUser.id) {
          const subs = new Set(Store.getSubordinates(currentUser.id).map(u => u.id));
          if (!subs.has(extra)) {
            UI.showToast?.("You can only view tasks for your direct reports");
            view = 'tasks'; filter = 'my'; extra = null;
          }
        }
      }

      State.currentView = view;
      if (filter) {
        if (view === 'project') State.currentProjectFilter = filter;
        else if (view === 'userTasks') State.userTasksFilter = filter;
        else State.currentFilter = filter;
      }
      if (extra) {
        if (view === 'project') State.currentProjectId = extra;
        if (view === 'userTasks') State.viewingUserId = extra;
        if (view === 'notes') State.notesNotebookId = extra;
      }
      EventBus?.emit('route:changed', { view, filter, extra });
      this.route();
    },

    // ============================================================
    //             TEAM WORKSPACE SUPPORT LOGIC
    // ============================================================

    // Clear one or all filters applied to the Team Workspace.
    clearTeamFilter(key) {
      const ws = State.teamWorkspace;
      switch (key) {
        case 'role': State.teamRoleFilter = ''; break;
        case 'shift': State.teamShiftFilter = ''; break;
        case 'reports': State.teamOnlyReports = false; break;
        case 'hideEmpty': State.teamHideEmpty = false; break;
        case 'overloaded': ws.overloadedOnly = false; break;
        case 'project': ws.projectFilter = ''; break;
        case 'search': ws.search = ''; break;
        case 'all':
        default:
          State.teamRoleFilter = '';
          State.teamShiftFilter = '';
          State.teamOnlyReports = false;
          State.teamHideEmpty = false;
          ws.overloadedOnly = false;
          ws.projectFilter = '';
          ws.search = '';
      }
      UI.renderTeamView();
    },

    // Inline task actions fired from member card previews (and row-expanded previews).
    handleTeamTaskAction(action, taskId, anchorEl) {
      const id = parseInt(taskId, 10) || taskId;
      const item = Store.items.find(i => String(i.id) === String(id));
      if (!item) return;
      if (action === 'open') {
        this.openEditModal(item.id);
        return;
      }
      if (action === 'priority') {
        const order = ['low', 'medium', 'high'];
        const next = order[(order.indexOf(item.priority) + 1) % order.length];
        const old = item.priority;
        item.priority = next;
        item.updatedAt = Date.now();
        Store.saveDebounced('items');
        UI.showToast(`Priority: ${old} → ${next}`);
        UI.renderTeamView();
        return;
      }
      if (action === 'reassign') {
        const delegable = Store.getDelegableUsers(Store.currentUserId);
        if (!delegable.length) { UI.showToast('No teammates available for reassign'); return; }
        // Mini prompt using confirm() for simplicity; a richer picker can
        // replace this without changing the call site.
        const names = delegable.map((u, i) => `${i + 1}. ${u.name}${u.id === item.assigneeId ? ' (current)' : ''}`).join('\n');
        const choice = window.prompt(`Reassign "${item.text}" to which teammate?\n\n${names}\n\nEnter a number:`, '');
        if (!choice) return;
        const idx = parseInt(choice, 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= delegable.length) { UI.showToast('Invalid choice'); return; }
        const target = delegable[idx];
        if (target.id === item.assigneeId) return;
        const prevId = item.assigneeId;
        item.assigneeId = target.id;
        item.updatedAt = Date.now();
        Store.activities.push({
          id: 'a' + Date.now(),
          itemId: item.id,
          userId: Store.currentUserId,
          action: 'reassigned',
          details: `to ${target.name}`,
          createdAt: Date.now()
        });
        Store.saveDebounced('items', 'activities');
        UI.showToast(`Reassigned to ${target.name}`, {
          label: 'Undo',
          onClick: () => {
            item.assigneeId = prevId;
            item.updatedAt = Date.now();
            Store.saveDebounced('items');
            UI.renderTeamView();
          }
        });
        UI.renderTeamView();
      }
    },

    // Timeline nav — shift the window by one full range step.
    shiftTeamTimeline(direction) {
      const ws = State.teamWorkspace;
      const range = parseInt(ws.timelineRange, 10) || 14;
      const base = ws.timelineStart ? new Date(ws.timelineStart + 'T00:00:00') : new Date();
      base.setHours(0, 0, 0, 0);
      base.setDate(base.getDate() + direction * range);
      ws.timelineStart = base.toISOString().split('T')[0];
      UI.renderTeamView();
    },

    // Drag-drop target handler from Timeline mode.
    // Two possible effects: reassign (different row), reschedule (different column),
    // or both. `newDate` may be '' (unscheduled) or an ISO date.
    applyTimelineDrop(taskId, newAssigneeId, newDate) {
      const item = Store.items.find(i => String(i.id) === String(taskId));
      if (!item) return;
      const prev = { assigneeId: item.assigneeId, date: item.date };
      let changed = false;
      const msgParts = [];

      if (newAssigneeId && item.assigneeId !== newAssigneeId) {
        item.assigneeId = newAssigneeId;
        changed = true;
        const target = Store.getUser(newAssigneeId);
        msgParts.push(`to ${target?.name || 'teammate'}`);
        Store.activities.push({
          id: 'a' + Date.now(),
          itemId: item.id,
          userId: Store.currentUserId,
          action: 'reassigned',
          details: `to ${target?.name || 'teammate'}`,
          createdAt: Date.now()
        });
      }
      // Normalize empty date → null (unscheduled column).
      const targetDate = newDate ? newDate : null;
      if (item.date !== targetDate) {
        item.date = targetDate;
        changed = true;
        msgParts.push(targetDate ? `for ${targetDate}` : '(unscheduled)');
      }
      if (!changed) return;
      item.updatedAt = Date.now();
      Store.saveDebounced('items', 'activities');
      UI.showToast(`Moved "${item.text.substring(0, 30)}${item.text.length > 30 ? '…' : ''}" ${msgParts.join(' ')}`, {
        label: 'Undo',
        onClick: () => {
          item.assigneeId = prev.assigneeId;
          item.date = prev.date;
          item.updatedAt = Date.now();
          Store.saveDebounced('items');
          UI.renderTeamView();
        }
      });
      UI.renderTeamView();
    },

    // ============================================================
    //              SHIFT WORKSPACE — Logic
    // ============================================================

    clearShiftFilter(key) {
      const ws = State.shiftWorkspace;
      if (key === 'all') {
        ws.search = '';
        ws.roleFilter = '';
        ws.shiftFilter = '';
        ws.showUnassignedOnly = false;
      } else if (key === 'role') ws.roleFilter = '';
      else if (key === 'shift') ws.shiftFilter = '';
      else if (key === 'unassigned') ws.showUnassignedOnly = false;
      else if (key === 'search') ws.search = '';
      UI.renderShiftBoard();
    },

    // Step date/week forward or backward by one logical period
    // (1 day in Day mode, 7 days in Week/Coverage mode). Allow an
    // override so Week mode can still use these in the header.
    shiftPrevPeriod(step) {
      const ws = State.shiftWorkspace;
      if (ws.mode === 'day' && !step) {
        const d = new Date((ws.date || getToday()) + 'T00:00:00');
        d.setDate(d.getDate() - 1);
        ws.date = d.toISOString().split('T')[0];
      } else {
        const d = new Date((ws.weekStart || UI.getMondayIso(new Date())) + 'T00:00:00');
        d.setDate(d.getDate() - (step || 7));
        ws.weekStart = d.toISOString().split('T')[0];
      }
      UI.renderShiftBoard();
    },

    shiftNextPeriod(step) {
      const ws = State.shiftWorkspace;
      if (ws.mode === 'day' && !step) {
        const d = new Date((ws.date || getToday()) + 'T00:00:00');
        d.setDate(d.getDate() + 1);
        ws.date = d.toISOString().split('T')[0];
      } else {
        const d = new Date((ws.weekStart || UI.getMondayIso(new Date())) + 'T00:00:00');
        d.setDate(d.getDate() + (step || 7));
        ws.weekStart = d.toISOString().split('T')[0];
      }
      UI.renderShiftBoard();
    },

    // Day-mode DnD: assign a user to the dropped-on shift (or remove
    // assignment if dropped onto Off Duty).
    applyShiftAssignment(userId, shiftId, date) {
      const user = Store.getUser(userId);
      if (!user) return;
      const prev = Store.shiftAssignments.find(sa =>
        sa.userId === userId && sa.startDate <= date && (!sa.endDate || sa.endDate >= date)
      );
      const prevShiftId = prev ? prev.shiftId : null;
      if (shiftId) {
        Store.assignShift(userId, shiftId, date);
        UI.showToast(`${user.name} → ${Store.getShift(shiftId)?.name || 'shift'}`, {
          label: 'Undo',
          onClick: () => {
            if (prevShiftId) Store.assignShift(userId, prevShiftId, date);
            else {
              const curr = Store.shiftAssignments.find(sa =>
                sa.userId === userId && sa.startDate <= date && (!sa.endDate || sa.endDate >= date)
              );
              if (curr) Store.removeShiftAssignment(curr.id);
            }
            UI.renderShiftBoard();
            UI.renderCurrentShiftInfo();
          }
        });
      } else if (prev) {
        Store.removeShiftAssignment(prev.id);
        UI.showToast(`${user.name} removed from ${Store.getShift(prevShiftId)?.name || 'shift'}`, {
          label: 'Undo',
          onClick: () => {
            Store.assignShift(userId, prevShiftId, date);
            UI.renderShiftBoard();
            UI.renderCurrentShiftInfo();
          }
        });
      }
      UI.renderShiftBoard();
      UI.renderCurrentShiftInfo();
    },

    // Week-mode chip drag: reassign a shift from (userFrom,dateFrom)
    // to (userTo,dateTo). When userFrom === userTo this is a pure
    // reschedule (move the day); otherwise it's a reassignment.
    applyShiftMove(userFrom, dateFrom, userTo, dateTo, shiftId) {
      // Remove source assignment on dateFrom.
      const src = Store.shiftAssignments.find(sa =>
        sa.userId === userFrom && sa.startDate <= dateFrom && (!sa.endDate || sa.endDate >= dateFrom)
      );
      const srcPrevShiftId = src ? src.shiftId : null;
      if (src) Store.removeShiftAssignment(src.id);
      // Capture target's existing assignment so we can undo it.
      const existingTarget = Store.shiftAssignments.find(sa =>
        sa.userId === userTo && sa.startDate <= dateTo && (!sa.endDate || sa.endDate >= dateTo)
      );
      const targetPrevShiftId = existingTarget ? existingTarget.shiftId : null;
      Store.assignShift(userTo, shiftId, dateTo);
      const fromName = Store.getUser(userFrom)?.name || '';
      const toName = Store.getUser(userTo)?.name || '';
      const msg = userFrom === userTo
        ? `Moved ${fromName}'s shift to ${dateTo}`
        : `Moved shift from ${fromName} (${dateFrom}) to ${toName} (${dateTo})`;
      UI.showToast(msg, {
        label: 'Undo',
        onClick: () => {
          // Restore target previous state.
          const curr = Store.shiftAssignments.find(sa =>
            sa.userId === userTo && sa.startDate <= dateTo && (!sa.endDate || sa.endDate >= dateTo)
          );
          if (curr) Store.removeShiftAssignment(curr.id);
          if (targetPrevShiftId) Store.assignShift(userTo, targetPrevShiftId, dateTo);
          // Restore source.
          if (srcPrevShiftId) Store.assignShift(userFrom, srcPrevShiftId, dateFrom);
          UI.renderShiftBoard();
          UI.renderCurrentShiftInfo();
        }
      });
      UI.renderShiftBoard();
      UI.renderCurrentShiftInfo();
    },

    // Select all members currently assigned to a shift on the
    // active Day-mode date, so the user can then apply a bulk move.
    selectAllInShift(shiftId) {
      const date = State.shiftWorkspace.date || getToday();
      const ids = Store.users
        .filter(u => Store.getUserShift(u.id, date)?.id === shiftId)
        .map(u => u.id);
      const set = new Set(State.shiftWorkspace.selectedUsers || []);
      for (const id of ids) set.add(id);
      State.shiftWorkspace.selectedUsers = Array.from(set);
      UI.renderShiftBoard();
    },

    // Copy the roster assigned to `shiftId` on the active day to the
    // following day. Existing assignments on tomorrow are overwritten.
    copyShiftRosterForward(shiftId) {
      const src = State.shiftWorkspace.date || getToday();
      const srcDate = new Date(src + 'T00:00:00');
      const tmw = new Date(srcDate); tmw.setDate(tmw.getDate() + 1);
      const tmwIso = tmw.toISOString().split('T')[0];
      const users = Store.users.filter(u => Store.getUserShift(u.id, src)?.id === shiftId);
      if (users.length === 0) { UI.showToast('No one is on that shift to copy'); return; }
      const undoOps = [];
      for (const u of users) {
        const existing = Store.shiftAssignments.find(sa =>
          sa.userId === u.id && sa.startDate <= tmwIso && (!sa.endDate || sa.endDate >= tmwIso)
        );
        undoOps.push({ userId: u.id, prevShiftId: existing ? existing.shiftId : null });
        Store.assignShift(u.id, shiftId, tmwIso);
      }
      const shiftName = Store.getShift(shiftId)?.name || 'shift';
      UI.showToast(`Copied ${users.length} member${users.length === 1 ? '' : 's'} on ${shiftName} to ${tmwIso}`, {
        label: 'Undo',
        onClick: () => {
          for (const op of undoOps) {
            const curr = Store.shiftAssignments.find(sa =>
              sa.userId === op.userId && sa.startDate <= tmwIso && (!sa.endDate || sa.endDate >= tmwIso)
            );
            if (curr) Store.removeShiftAssignment(curr.id);
            if (op.prevShiftId) Store.assignShift(op.userId, op.prevShiftId, tmwIso);
          }
          UI.renderShiftBoard();
        }
      });
      UI.renderShiftBoard();
    },

    // Copy all assignments from the active day to the next day. When
    // target existing assignments would conflict, they're overwritten
    // but captured in an undo snapshot for the Undo toast.
    copyShiftsForward() {
      const src = State.shiftWorkspace.date || getToday();
      const srcDate = new Date(src + 'T00:00:00');
      const tmw = new Date(srcDate); tmw.setDate(tmw.getDate() + 1);
      const tmwIso = tmw.toISOString().split('T')[0];
      let applied = 0;
      const undoOps = [];
      for (const u of Store.users) {
        const srcShift = Store.getUserShift(u.id, src);
        if (!srcShift) continue;
        const existing = Store.shiftAssignments.find(sa =>
          sa.userId === u.id && sa.startDate <= tmwIso && (!sa.endDate || sa.endDate >= tmwIso)
        );
        undoOps.push({ userId: u.id, prevShiftId: existing ? existing.shiftId : null });
        Store.assignShift(u.id, srcShift.id, tmwIso);
        applied++;
      }
      if (applied === 0) { UI.showToast('Nothing to copy — no shifts on ' + src); return; }
      UI.showToast(`Copied ${applied} assignment${applied === 1 ? '' : 's'} to ${tmwIso}`, {
        label: 'Undo',
        onClick: () => {
          for (const op of undoOps) {
            const curr = Store.shiftAssignments.find(sa =>
              sa.userId === op.userId && sa.startDate <= tmwIso && (!sa.endDate || sa.endDate >= tmwIso)
            );
            if (curr) Store.removeShiftAssignment(curr.id);
            if (op.prevShiftId) Store.assignShift(op.userId, op.prevShiftId, tmwIso);
          }
          UI.renderShiftBoard();
        }
      });
      UI.renderShiftBoard();
    },

    // Bulk-assign selected members to a shift over a date range.
    applyShiftBulkAssign() {
      const ws = State.shiftWorkspace;
      const ids = ws.selectedUsers || [];
      if (ids.length === 0) { UI.showToast('Select members first'); return; }
      const shiftSel = document.getElementById('shiftWsBulkShift');
      const rangeSel = document.getElementById('shiftWsBulkRange');
      const shiftVal = shiftSel?.value;
      if (!shiftVal) { UI.showToast('Pick a target shift'); return; }
      const rangeKey = rangeSel?.value || 'day';
      const dayCount = rangeKey === 'day' ? 1 : rangeKey === 'week' ? 7 : rangeKey === '2weeks' ? 14 : 28;
      const baseDate = ws.mode === 'day' ? (ws.date || getToday()) : (ws.weekStart || UI.getMondayIso(new Date()));
      const days = UI.getDateRange(baseDate, dayCount);
      const undoOps = [];
      let applied = 0;
      for (const uid of ids) {
        for (const d of days) {
          const existing = Store.shiftAssignments.find(sa =>
            sa.userId === uid && sa.startDate <= d && (!sa.endDate || sa.endDate >= d)
          );
          undoOps.push({ userId: uid, date: d, prevShiftId: existing ? existing.shiftId : null });
          if (shiftVal === '__off') {
            if (existing) Store.removeShiftAssignment(existing.id);
          } else {
            Store.assignShift(uid, shiftVal, d);
          }
          applied++;
        }
      }
      const msg = shiftVal === '__off'
        ? `Removed shifts from ${ids.length} member${ids.length === 1 ? '' : 's'} over ${dayCount} day${dayCount === 1 ? '' : 's'}`
        : `Assigned ${ids.length} member${ids.length === 1 ? '' : 's'} to ${Store.getShift(shiftVal)?.name || 'shift'} over ${dayCount} day${dayCount === 1 ? '' : 's'}`;
      ws.selectedUsers = [];
      UI.showToast(msg, {
        label: 'Undo',
        onClick: () => {
          for (const op of undoOps) {
            const curr = Store.shiftAssignments.find(sa =>
              sa.userId === op.userId && sa.startDate <= op.date && (!sa.endDate || sa.endDate >= op.date)
            );
            if (curr) Store.removeShiftAssignment(curr.id);
            if (op.prevShiftId) Store.assignShift(op.userId, op.prevShiftId, op.date);
          }
          UI.renderShiftBoard();
        }
      });
      UI.renderShiftBoard();
      UI.renderCurrentShiftInfo();
    },

    // Week-mode cell popover: pick a shift (or Off) and apply to that cell.
    // Reuses the quick-actions-menu pattern — a floating popover anchored
    // to the cell with buttons for each shift.
    openShiftQuickAssign(anchorEl, userId, date) {
      const pop = document.getElementById('shiftWsPopover');
      if (!pop || !userId || !date) return;
      const current = Store.getUserShift(userId, date);
      const buttons = Store.shifts.map(s => {
        const active = current && current.id === s.id && !current._fromPattern;
        return `<button class="shift-ws-popover-item${active ? ' active' : ''}" data-shift-id="${s.id}" style="--shift-color:${s.color || '#6366f1'}">${escapeHtml(s.name)} <small>${s.startHour}:00–${s.endHour}:00</small></button>`;
      }).join('');
      pop.innerHTML = `
        <div class="shift-ws-popover-title">${escapeHtml(Store.getUser(userId)?.name || '')} · ${date}</div>
        ${buttons}
        <button class="shift-ws-popover-item shift-ws-popover-off" data-shift-id="">💤 No shift</button>
        <div class="shift-ws-popover-divider"></div>
        <button class="shift-ws-popover-item" data-apply-week="1" data-user-id="${userId}" data-date="${date}">↻ Apply selected to whole week</button>
      `;
      pop.setAttribute('data-user-id', userId);
      pop.setAttribute('data-date', date);
      // Position below the cell, clamped to viewport.
      const r = anchorEl.getBoundingClientRect();
      pop.style.left = Math.min(window.innerWidth - 260, Math.max(8, r.left)) + 'px';
      pop.style.top = (r.bottom + window.scrollY + 4) + 'px';
      pop.classList.add('open');
      pop.setAttribute('aria-hidden', 'false');
    },

    closeShiftQuickAssign() {
      const pop = document.getElementById('shiftWsPopover');
      if (!pop) return;
      pop.classList.remove('open');
      pop.setAttribute('aria-hidden', 'true');
    },

    // Open the recurring-pattern modal for a user. The modal is a
    // lightweight overlay — we reuse the existing shift management
    // modal chrome but swap body content.
    openShiftPatternModal(userId) {
      const user = Store.getUser(userId);
      if (!user) return;
      const overlay = document.getElementById('shiftPatternModalOverlay');
      if (!overlay) return;
      const patterns = Store.getShiftPatternsForUser(userId);
      const patternsHtml = patterns.length === 0
        ? '<div class="shift-pattern-empty">No recurring patterns yet</div>'
        : patterns.map(p => {
          const s = Store.getShift(p.shiftId);
          const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
          const days = p.daysOfWeek.map(d => dayNames[d]).join(', ');
          return `
            <div class="shift-pattern-row">
              <span class="shift-ws-legend-swatch" style="background:${s?.color || '#6366f1'}"></span>
              <div class="shift-pattern-row-body">
                <strong>${escapeHtml(s?.name || 'Unknown')}</strong>
                <div class="shift-pattern-row-sub">${days} · from ${p.startDate}${p.endDate ? ' to ' + p.endDate : ''}</div>
              </div>
              <button class="btn btn-secondary btn-xs shift-pattern-delete" data-pattern-id="${p.id}" aria-label="Delete pattern">✕</button>
            </div>
          `;
        }).join('');
      document.getElementById('shiftPatternUserName').textContent = user.name;
      document.getElementById('shiftPatternList').innerHTML = patternsHtml;
      document.getElementById('shiftPatternShiftSelect').innerHTML =
        '<option value="">Choose shift…</option>' +
        Store.shifts.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
      document.getElementById('shiftPatternStart').value = getToday();
      document.getElementById('shiftPatternEnd').value = '';
      document.querySelectorAll('.shift-pattern-day-check').forEach(cb => { cb.checked = [1,2,3,4,5].includes(parseInt(cb.value, 10)); });
      overlay.dataset.userId = userId;
      overlay.classList.add('visible');
    },

    closeShiftPatternModal() {
      document.getElementById('shiftPatternModalOverlay')?.classList.remove('visible');
    },

    saveShiftPattern() {
      const overlay = document.getElementById('shiftPatternModalOverlay');
      const userId = overlay?.dataset.userId;
      const shiftId = document.getElementById('shiftPatternShiftSelect')?.value;
      const startDate = document.getElementById('shiftPatternStart')?.value;
      const endDate = document.getElementById('shiftPatternEnd')?.value || null;
      if (!userId || !shiftId || !startDate) { UI.showToast('Pick a shift and start date'); return; }
      const days = Array.from(document.querySelectorAll('.shift-pattern-day-check:checked'))
        .map(cb => parseInt(cb.value, 10)).sort();
      if (days.length === 0) { UI.showToast('Pick at least one day of the week'); return; }
      Store.addShiftPattern(userId, shiftId, days, startDate, endDate);
      UI.showToast('Recurring pattern saved');
      this.openShiftPatternModal(userId); // refresh list
      UI.renderShiftBoard();
    },

    deleteShiftPattern(patternId) {
      const overlay = document.getElementById('shiftPatternModalOverlay');
      const userId = overlay?.dataset.userId;
      Store.removeShiftPattern(patternId);
      UI.showToast('Pattern removed');
      if (userId) this.openShiftPatternModal(userId);
      UI.renderShiftBoard();
    },

    // ============================================================
    //              CALLBACK LOGIC
    // ============================================================

    clearCallbackFilter(key) {
      const cv = State.callbacksView;
      if (key === 'all') {
        cv.search = '';
        cv.status = 'active';
        cv.assigneeFilter = '';
        cv.shiftFilter = '';
        cv.dateFilter = '';
      } else if (key === 'search') cv.search = '';
      else if (key === 'status') cv.status = 'active';
      else if (key === 'assignee') cv.assigneeFilter = '';
      else if (key === 'shift') cv.shiftFilter = '';
      else if (key === 'date') cv.dateFilter = '';
      UI.renderCallbacksView();
    },

    // Open the New/Edit Callback modal. Pass `preset` to override
    // defaults (e.g. from the shift workspace's per-user "log callback"
    // quick-action). Pass `editId` to edit an existing callback.
    openCallbackModal(preset = {}, editId = null) {
      const overlay = document.getElementById('callbackModalOverlay');
      if (!overlay) return;
      const currentUser = Store.getCurrentUser();
      overlay._editId = editId;

      // Populate assignee select honoring hierarchical visibility.
      const assigneeSel = document.getElementById('cbFieldAssignee');
      if (assigneeSel) {
        const level = getRoleLevel(currentUser.role);
        let options;
        if (level >= 4) options = Store.users;
        else if (level >= 2) options = [currentUser, ...Store.getSubordinates(currentUser.id)];
        else options = [currentUser];
        assigneeSel.innerHTML = options.map(u => `<option value="${u.id}">${escapeHtml(u.name)}</option>`).join('');
      }

      // Populate shift select.
      const shiftSel = document.getElementById('cbFieldShift');
      if (shiftSel) {
        shiftSel.innerHTML = '<option value="">Auto (from assignee\'s schedule)</option>' +
          Store.shifts.map(s => `<option value="${s.id}">${escapeHtml(s.name)} (${s.startHour}:00–${s.endHour}:00)</option>`).join('');
      }

      // Hydrate fields.
      let data;
      if (editId) {
        data = Store.callbacks.find(c => c.id === editId) || {};
        document.getElementById('callbackModalTitle').textContent = '✎ Edit callback';
      } else {
        data = {
          assigneeId: preset.assigneeId || currentUser.id,
          shiftDate: preset.shiftDate || getToday(),
          shiftId: preset.shiftId || '',
          priority: 'normal',
          ...preset
        };
        document.getElementById('callbackModalTitle').textContent = '📞 New callback';
      }
      document.getElementById('cbFieldName').value = data.contactName || '';
      document.getElementById('cbFieldPhone').value = data.contactPhone || '';
      document.getElementById('cbFieldEmail').value = data.contactEmail || '';
      document.getElementById('cbFieldReason').value = data.reason || '';
      document.getElementById('cbFieldNotes').value = data.notes || '';
      document.getElementById('cbFieldPriority').value = data.priority || 'normal';
      document.getElementById('cbFieldAssignee').value = data.assigneeId || currentUser.id;
      document.getElementById('cbFieldShiftDate').value = data.shiftDate || getToday();
      document.getElementById('cbFieldShift').value = data.shiftId || '';
      document.getElementById('cbFieldDueTime').value = data.dueTime || '';

      overlay.classList.add('visible');
      setTimeout(() => document.getElementById('cbFieldName')?.focus(), 30);
    },

    closeCallbackModal() {
      document.getElementById('callbackModalOverlay')?.classList.remove('visible');
    },

    saveCallbackFromModal() {
      const overlay = document.getElementById('callbackModalOverlay');
      const editId = overlay?._editId;
      const data = {
        contactName: document.getElementById('cbFieldName').value.trim(),
        contactPhone: document.getElementById('cbFieldPhone').value.trim(),
        contactEmail: document.getElementById('cbFieldEmail').value.trim(),
        reason: document.getElementById('cbFieldReason').value.trim(),
        notes: document.getElementById('cbFieldNotes').value.trim(),
        priority: document.getElementById('cbFieldPriority').value,
        assigneeId: document.getElementById('cbFieldAssignee').value,
        shiftDate: document.getElementById('cbFieldShiftDate').value || getToday(),
        shiftId: document.getElementById('cbFieldShift').value || null,
        dueTime: document.getElementById('cbFieldDueTime').value || null
      };
      if (!data.contactName) { UI.showToast('Contact name is required'); return; }
      if (!data.contactPhone && !data.contactEmail) { UI.showToast('Phone or email is required'); return; }
      if (!data.reason) { UI.showToast('Reason is required'); return; }

      if (editId) {
        Store.updateCallback(editId, data);
        UI.showToast('Callback updated');
      } else {
        Store.createCallback(data);
        UI.showToast('Callback logged');
      }
      this.closeCallbackModal();
      UI.renderCallbacksView();
      UI.renderCallbackSidebarBadge();
    },

    // Dispatcher for per-card actions.
    handleCallbackAction(action, id) {
      const cb = Store.callbacks.find(c => c.id === id);
      if (!cb) return;
      if (action === 'complete') return this.openCallbackCompleteModal(id);
      if (action === 'reschedule') return this.openCallbackRescheduleModal(id);
      if (action === 'edit') return this.openCallbackModal({}, id);
      if (action === 'reassign') return this._promptCallbackReassign(id);
      if (action === 'cancel') {
        if (!confirm('Cancel this callback?')) return;
        Store.cancelCallback(id, '');
        UI.showToast('Callback cancelled');
        UI.renderCallbacksView();
        UI.renderCallbackSidebarBadge();
        return;
      }
      if (action === 'reopen') {
        Store.updateCallback(id, { status: 'pending', outcome: null, completedAt: null, cancelledAt: null });
        UI.showToast('Callback reopened as pending');
        UI.renderCallbacksView();
        UI.renderCallbackSidebarBadge();
        return;
      }
      if (action === 'delete') {
        if (!confirm('Delete this callback permanently?')) return;
        Store.deleteCallback(id);
        UI.showToast('Callback deleted');
        UI.renderCallbacksView();
        UI.renderCallbackSidebarBadge();
        return;
      }
    },

    _promptCallbackReassign(id) {
      const cb = Store.callbacks.find(c => c.id === id);
      if (!cb) return;
      const currentUser = Store.getCurrentUser();
      const level = getRoleLevel(currentUser.role);
      // Candidate pool mirrors visibility: self + subs (lead/mgr) or everyone (upper).
      const candidates = level >= 4 ? Store.users
        : level >= 2 ? [currentUser, ...Store.getSubordinates(currentUser.id)]
        : [currentUser];
      const choices = candidates.filter(u => u.id !== cb.assigneeId);
      if (choices.length === 0) { UI.showToast('No one else to reassign to'); return; }
      const label = choices.map((u, i) => `${i + 1}. ${u.name}`).join('\n');
      const pick = prompt('Reassign to:\n' + label + '\n\nEnter number:', '1');
      const idx = parseInt(pick, 10) - 1;
      if (isNaN(idx) || idx < 0 || idx >= choices.length) return;
      Store.reassignCallback(id, choices[idx].id);
      UI.showToast(`Reassigned to ${choices[idx].name}`);
      UI.renderCallbacksView();
      UI.renderCallbackSidebarBadge();
    },

    openCallbackCompleteModal(id) {
      const cb = Store.callbacks.find(c => c.id === id);
      if (!cb) return;
      const overlay = document.getElementById('callbackCompleteOverlay');
      if (!overlay) return;
      overlay._callbackId = id;
      document.getElementById('cbCompleteSummary').innerHTML = `
        <div><strong>${escapeHtml(cb.contactName)}</strong> · ${escapeHtml(cb.contactPhone || '(no phone)')}</div>
        <div class="callback-complete-reason">${escapeHtml(cb.reason || '')}</div>
      `;
      document.getElementById('cbCompleteNotes').value = '';
      document.querySelector('input[name="cbOutcome"][value="reached"]').checked = true;
      overlay.classList.add('visible');
    },

    closeCallbackCompleteModal() {
      document.getElementById('callbackCompleteOverlay')?.classList.remove('visible');
    },

    confirmCallbackComplete() {
      const overlay = document.getElementById('callbackCompleteOverlay');
      const id = overlay?._callbackId;
      if (!id) return;
      const outcome = document.querySelector('input[name="cbOutcome"]:checked')?.value || 'reached';
      const notes = document.getElementById('cbCompleteNotes').value.trim();
      Store.completeCallback(id, outcome, notes);
      this.closeCallbackCompleteModal();
      UI.showToast('Callback marked complete');
      UI.renderCallbacksView();
      UI.renderCallbackSidebarBadge();
    },

    openCallbackRescheduleModal(id) {
      const cb = Store.callbacks.find(c => c.id === id);
      if (!cb) return;
      const overlay = document.getElementById('callbackRescheduleOverlay');
      if (!overlay) return;
      overlay._callbackId = id;

      document.getElementById('cbRescheduleSummary').innerHTML = `
        <div><strong>${escapeHtml(cb.contactName)}</strong> · ${escapeHtml(cb.contactPhone || '(no phone)')}</div>
        <div class="callback-complete-reason">${escapeHtml(cb.reason || '')}</div>
      `;
      // Default to next day.
      const next = new Date(cb.shiftDate + 'T00:00:00');
      next.setDate(next.getDate() + 1);
      document.getElementById('cbRescheduleDate').value = next.toISOString().split('T')[0];

      // Populate reassign dropdown.
      const sel = document.getElementById('cbRescheduleAssignee');
      const currentUser = Store.getCurrentUser();
      const level = getRoleLevel(currentUser.role);
      const candidates = level >= 4 ? Store.users
        : level >= 2 ? [currentUser, ...Store.getSubordinates(currentUser.id)]
        : [currentUser];
      sel.innerHTML = '<option value="">Keep same assignee</option>' +
        candidates.map(u => `<option value="${u.id}">${escapeHtml(u.name)}</option>`).join('');

      overlay.classList.add('visible');
    },

    closeCallbackRescheduleModal() {
      document.getElementById('callbackRescheduleOverlay')?.classList.remove('visible');
    },

    confirmCallbackReschedule() {
      const overlay = document.getElementById('callbackRescheduleOverlay');
      const id = overlay?._callbackId;
      if (!id) return;
      const toDate = document.getElementById('cbRescheduleDate').value;
      const toAssignee = document.getElementById('cbRescheduleAssignee').value || null;
      if (!toDate) { UI.showToast('Pick a date'); return; }
      Store.rescheduleCallback(id, toDate, toAssignee);
      this.closeCallbackRescheduleModal();
      UI.showToast('Rescheduled to ' + toDate);
      UI.renderCallbacksView();
      UI.renderCallbackSidebarBadge();
    },

    // =============== Rebalance modal ===============
    // Opens a modal populated with an overloaded member's active+overdue
    // tasks. The user chooses a target teammate (sorted by availability)
    // and bulk-reassigns selected tasks in one shot with Undo support.
    openRebalanceModal(sourceUserId) {
      const source = Store.getUser(sourceUserId);
      if (!source) return;
      const overlay = document.getElementById('rebalanceModalOverlay');
      if (!overlay) return;
      State._rebalanceSourceId = sourceUserId;

      // Render source header + target dropdown + task list.
      const ds = UI.computeTeamDataset();
      const bucket = UI.computeMemberWorkload(sourceUserId);
      const srcEl = document.getElementById('rebalanceSource');
      srcEl.innerHTML = `
        <div class="rebalance-source-info">
          <div class="team-row-avatar" style="background:${source.color}">${getInitials(source.name)}</div>
          <div>
            <div class="team-row-member-name">${escapeHtml(source.name)}</div>
            <div class="team-row-role"><span class="team-role-badge role-${source.role}">${getRoleLabel(source.role)}</span></div>
          </div>
          <div class="rebalance-source-stats">
            <span>${bucket.pending.length} pending</span>
            <span class="rebalance-source-divider">·</span>
            <span style="color:var(--danger);">${bucket.overdue.length} overdue</span>
            <span class="rebalance-source-divider">·</span>
            <span>${bucket.score}% util</span>
          </div>
        </div>
      `;

      // Candidate teammates (exclude source), sorted by composite score ascending.
      const candidates = Store.users
        .filter(u => u.id !== sourceUserId)
        .map(u => ({ user: u, score: (ds.byAssignee[u.id]?.score ?? UI.computeMemberWorkload(u.id).score) }))
        .sort((a, b) => a.score - b.score);
      const targetSel = document.getElementById('rebalanceTargetSelect');
      targetSel.innerHTML = candidates.map(c =>
        `<option value="${c.user.id}">${escapeHtml(c.user.name)} — ${getRoleLabel(c.user.role)} (${c.score}% util)</option>`
      ).join('');

      // Task list: overdue first.
      const taskList = bucket.pending.slice().sort((a, b) => {
        const ao = a.date && a.date < getToday() ? 0 : 1;
        const bo = b.date && b.date < getToday() ? 0 : 1;
        if (ao !== bo) return ao - bo;
        if (!a.date && !b.date) return 0;
        if (!a.date) return 1;
        if (!b.date) return -1;
        return a.date.localeCompare(b.date);
      });
      const tasksEl = document.getElementById('rebalanceTasks');
      tasksEl.innerHTML = taskList.map(t => {
        const overdue = t.date && t.date < getToday();
        const proj = Store.getProject(t.pid);
        return `
          <label class="rebalance-task-row ${overdue ? 'overdue' : ''}">
            <input type="checkbox" class="rebalance-task-check" data-task-id="${t.id}">
            <span class="team-task-priority priority-${t.priority}"></span>
            <span class="rebalance-task-text">${escapeHtml(t.text)}</span>
            ${proj ? `<span class="rebalance-task-project">${proj.icon || ''} ${escapeHtml(proj.name)}</span>` : ''}
            <span class="rebalance-task-due ${overdue ? 'overdue' : ''}">${t.date ? (overdue ? '⚠ ' + t.date : t.date) : '—'}</span>
          </label>
        `;
      }).join('') || '<div class="team-empty-row">No pending tasks to rebalance</div>';

      this._updateRebalanceCount();
      overlay.classList.add('visible');
    },

    _updateRebalanceCount() {
      const checked = document.querySelectorAll('.rebalance-task-check:checked').length;
      const el = document.getElementById('rebalanceSelectedCount');
      if (el) el.textContent = `${checked} selected`;
      const confirmBtn = document.getElementById('rebalanceConfirmBtn');
      if (confirmBtn) confirmBtn.disabled = checked === 0;
    },

    closeRebalanceModal() {
      const overlay = document.getElementById('rebalanceModalOverlay');
      if (overlay) overlay.classList.remove('visible');
      State._rebalanceSourceId = null;
    },

    confirmRebalance() {
      const target = document.getElementById('rebalanceTargetSelect')?.value;
      if (!target) return;
      const checked = Array.from(document.querySelectorAll('.rebalance-task-check:checked'));
      if (!checked.length) { UI.showToast('Select at least one task'); return; }
      const ids = checked.map(cb => cb.dataset.taskId);
      const snapshot = [];
      const targetUser = Store.getUser(target);
      for (const id of ids) {
        const it = Store.items.find(i => String(i.id) === String(id));
        if (!it) continue;
        snapshot.push({ id: it.id, prev: it.assigneeId });
        it.assigneeId = target;
        it.updatedAt = Date.now();
        Store.activities.push({
          id: 'a' + Date.now() + '-' + it.id,
          itemId: it.id,
          userId: Store.currentUserId,
          action: 'reassigned',
          details: `to ${targetUser?.name || 'teammate'} (rebalance)`,
          createdAt: Date.now()
        });
      }
      Store.saveDebounced('items', 'activities');
      this.closeRebalanceModal();
      UI.renderTeamView();
      UI.showToast(`Reassigned ${snapshot.length} task${snapshot.length === 1 ? '' : 's'} to ${targetUser?.name || 'teammate'}`, {
        label: 'Undo',
        onClick: () => {
          for (const s of snapshot) {
            const it = Store.items.find(i => i.id === s.id);
            if (it) { it.assigneeId = s.prev; it.updatedAt = Date.now(); }
          }
          Store.saveDebounced('items');
          UI.renderTeamView();
        }
      });
    },

    // =============== Saved team views ===============
    promptTeamSaveView() {
      const overlay = document.getElementById('teamSaveViewModalOverlay');
      if (!overlay) return;
      const nameEl = document.getElementById('teamSaveViewName');
      if (nameEl) { nameEl.value = ''; setTimeout(() => nameEl.focus(), 50); }
      overlay.classList.add('visible');
    },

    saveCurrentTeamView(name) {
      if (!name || !name.trim()) { UI.showToast('View needs a name'); return; }
      const ws = State.teamWorkspace;
      const view = {
        id: 'tv' + Date.now(),
        name: name.trim(),
        filters: {
          mode: ws.mode,
          search: ws.search,
          teamRoleFilter: State.teamRoleFilter,
          teamShiftFilter: State.teamShiftFilter,
          teamOnlyReports: State.teamOnlyReports,
          teamHideEmpty: State.teamHideEmpty,
          overloadedOnly: ws.overloadedOnly,
          projectFilter: ws.projectFilter,
          rowsSortBy: ws.rowsSortBy,
          rowsSortDir: ws.rowsSortDir,
          timelineRange: ws.timelineRange
        }
      };
      Store.savedTeamViews = Store.savedTeamViews || [];
      Store.savedTeamViews.push(view);
      Store.saveDebounced('savedTeamViews');
      UI.syncTeamSavedViews();
      UI.showToast(`Saved view "${view.name}"`);
      document.getElementById('teamSaveViewModalOverlay')?.classList.remove('visible');
    },

    applyTeamSavedView(id) {
      const view = (Store.savedTeamViews || []).find(v => v.id === id);
      if (!view) return;
      const f = view.filters || {};
      const ws = State.teamWorkspace;
      if (f.mode) ws.mode = f.mode;
      ws.search = f.search || '';
      State.teamRoleFilter = f.teamRoleFilter || '';
      State.teamShiftFilter = f.teamShiftFilter || '';
      State.teamOnlyReports = !!f.teamOnlyReports;
      State.teamHideEmpty = !!f.teamHideEmpty;
      ws.overloadedOnly = !!f.overloadedOnly;
      ws.projectFilter = f.projectFilter || '';
      ws.rowsSortBy = f.rowsSortBy || 'utilization';
      ws.rowsSortDir = f.rowsSortDir || 'desc';
      ws.timelineRange = f.timelineRange || 14;
      UI.renderTeamView();
      UI.showToast(`Applied "${view.name}"`);
    },

    deleteCurrentTeamSavedView() {
      const sel = document.getElementById('teamSavedViewSelect');
      const id = sel?.value;
      if (!id) { UI.showToast('Pick a saved view to delete'); return; }
      const view = (Store.savedTeamViews || []).find(v => v.id === id);
      if (!view) return;
      if (!confirm(`Delete saved view "${view.name}"?`)) return;
      Store.savedTeamViews = Store.savedTeamViews.filter(v => v.id !== id);
      Store.saveDebounced('savedTeamViews');
      UI.syncTeamSavedViews();
      UI.showToast(`Deleted "${view.name}"`);
    },

    addTask(context = 'global') {
      const isProject = context === 'project';
      const textEl = document.getElementById(isProject ? 'projectTaskInput' : 'taskInput');
      const text = textEl.value.trim();
      if (!text) {
        if (window.CRMUIModule?.setFieldError) {
          window.CRMUIModule.setFieldError(textEl, 'Task title is required');
        }
        return;
      }
      if (window.CRMUIModule?.clearFieldError) window.CRMUIModule.clearFieldError(textEl);

      const currentUser = Store.getCurrentUser();
      const timeEstimateEl = document.getElementById(isProject ? 'projectInputTimeEstimate' : 'inputTimeEstimate');
      const timeEstimate = timeEstimateEl ? (parseInt(timeEstimateEl.value, 10) || 0) : 0;

      const assigneeId = document.getElementById(isProject ? 'projectInputAssignee' : 'inputAssignee').value || currentUser.id;
      const isDelegation = assigneeId !== currentUser.id;

      const newItem = {
        id: Date.now(),
        text,
        type: document.getElementById(isProject ? 'projectInputType' : 'inputType').value,
        priority: document.getElementById(isProject ? 'projectInputPriority' : 'inputPriority').value,
        status: document.getElementById(isProject ? 'projectInputStatus' : 'inputStatus')?.value || 'todo',
        pid: isProject ? State.currentProjectId : (document.getElementById('inputProject').value || null),
        assigneeId,
        createdById: currentUser.id,
        date: document.getElementById(isProject ? 'projectInputDate' : 'inputDate').value || null,
        time: document.getElementById(isProject ? 'projectInputTime' : 'inputTime').value || null,
        recurrence: 'none',
        recurDetails: null,
        done: false,
        archived: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        dependsOn: [],
        timeEstimate,
        timeSpent: 0,
        attachments: []
      };

      Store.items.push(newItem);
      Store.addActivity(newItem.id, currentUser.id, 'created', 'Task created');
      
      // Track delegation if assigned to someone else
      if (isDelegation) {
        const assignee = Store.getUser(assigneeId);
        Store.addActivity(newItem.id, currentUser.id, 'delegated', `Delegated to ${assignee?.name || 'unknown'}`);
      }
      
      Store.save();
      textEl.value = '';
      if (timeEstimateEl) timeEstimateEl.value = '';
      this.route();
      UI.showToast('Task added');
    },

    toggleTask(id) {
      if (window.CRMDomain?.tasks?.toggleComplete) {
        const item = Store.items.find(i => i.id === parseInt(id, 10));
        if (!item) return;
        const nextDone = !item.done;
        window.CRMDomain.tasks.toggleComplete(Store, id, nextDone);
        item.done = nextDone;
        if (item.done && item.status !== 'done') {
          item.status = 'done';
          Store.addActivity(item.id, Store.getCurrentUser().id, 'completed', 'Task marked as done');
        } else if (!item.done && item.status === 'done') {
          item.status = 'todo';
          Store.addActivity(item.id, Store.getCurrentUser().id, 'reopened', 'Task reopened');
        }
        Store.save();
        this.route();
        return;
      }
      const item = Store.items.find(i => i.id === parseInt(id, 10));
      if (item) {
        const wasDone = item.done;
        item.done = !item.done;
        if (item.done && item.status !== 'done') {
          item.status = 'done';
          Store.addActivity(item.id, Store.getCurrentUser().id, 'completed', 'Task marked as done');
        } else if (!item.done && item.status === 'done') {
          item.status = 'todo';
          Store.addActivity(item.id, Store.getCurrentUser().id, 'reopened', 'Task reopened');
        }
        Store.save();
        this.route();
      }
    },

    deleteTask(id) {
      const numericId = parseInt(id, 10);
      const item = Store.items.find(i => i.id === numericId);
      if (!item) return;
      if (!confirm('Delete this task?')) return;

      const snapshot = JSON.parse(JSON.stringify(item));
      const index = Store.items.indexOf(item);
      Store.items.splice(index, 1);
      Store.saveDebounced('items');
      this.route();

      UI.showToast(`Task "${item.text.slice(0, 40)}" deleted`, {
        label: 'Undo',
        onClick: () => {
          // Re-insert at original index so ordering is preserved.
          Store.items.splice(Math.min(index, Store.items.length), 0, snapshot);
          Store.saveDebounced('items');
          Logic.route();
          UI.showToast('Task restored');
        }
      });
    },

    openEditModal(id) {
      const item = Store.items.find(i => i.id === parseInt(id, 10));
      if (!item) return;

      State.editingItemId = item.id;
      UI.renderAssigneeSelects();
      UI.renderProjectSelects();

      document.getElementById('editText').value = item.text || '';
      document.getElementById('editType').value = item.type || 'task';
      document.getElementById('editStatus').value = item.status || 'todo';
      document.getElementById('editPriority').value = item.priority || 'low';
      document.getElementById('editAssignee').value = item.assigneeId || '';
      document.getElementById('editProject').value = item.pid || '';
      document.getElementById('editDate').value = item.date || '';
      document.getElementById('editTime').value = item.time || '';
      document.getElementById('editTimeEstimate').value = item.timeEstimate || 0;
      document.getElementById('editRecurrence').value = item.recurrence || 'none';

      syncRecurUI(
        document.getElementById('editRecurrence'),
        document.getElementById('editRecurOptions'),
        document.getElementById('editRecurWeekly'),
        document.getElementById('editRecurMonthly')
      );

      document.getElementById('editModalOverlay').classList.add('visible');
    },

    closeEditModal() {
      State.editingItemId = null;
      document.getElementById('editModalOverlay').classList.remove('visible');
    },

    saveEditModal() {
      const item = Store.items.find(i => i.id === State.editingItemId);
      if (!item) return;

      const text = document.getElementById('editText').value.trim();
      if (!text) return UI.showToast('Task text is required');

      const oldStatus = item.status || 'todo';
      item.text = text;
      item.type = document.getElementById('editType').value;
      item.status = document.getElementById('editStatus').value || 'todo';
      item.priority = document.getElementById('editPriority').value;
      item.assigneeId = document.getElementById('editAssignee').value || null;
      item.pid = document.getElementById('editProject').value || null;
      item.date = document.getElementById('editDate').value || null;
      item.time = document.getElementById('editTime').value || null;
      item.timeEstimate = parseInt(document.getElementById('editTimeEstimate').value, 10) || 0;
      item.recurrence = document.getElementById('editRecurrence').value || 'none';
      item.done = item.status === 'done';

      if (oldStatus !== item.status) {
        Store.addActivity(item.id, Store.getCurrentUser().id, 'status_changed', `Status changed from ${oldStatus} to ${item.status}`);
      }

      Store.save();
      this.closeEditModal();
      this.route();
      UI.showToast('Task updated');
    },

    // Project management
    startProjectEdit() {
      const project = Store.getProject(State.currentProjectId);
      if (!project) return;

      document.getElementById('editProjectName').value = project.name || '';
      document.getElementById('editProjectIcon').value = project.icon || '📁';
      document.getElementById('editProjectColor').value = project.color || '#6366f1';
      document.getElementById('editProjectPrivacy').value = project.privacy || 'personal';

      // Only upper mgmt sees & can edit visibilityRole.
      const currentUser = Store.getCurrentUser();
      const isUpper = getRoleLevel(currentUser.role) >= 4;
      const visSel = document.getElementById('editProjectVisibilityRole');
      if (visSel) visSel.value = project.visibilityRole || 'everyone';
      document.querySelectorAll('#projectEditBox .role-upper-only').forEach(el => {
        el.classList.toggle('hidden', !isUpper);
      });

      document.getElementById('projectEditBox').classList.add('visible');
    },

    cancelProjectEdit() {
      document.getElementById('projectEditBox').classList.remove('visible');
    },

    saveProjectEdit() {
      const project = Store.getProject(State.currentProjectId);
      if (!project) return;

      const name = document.getElementById('editProjectName').value.trim();
      if (!name) return UI.showToast('Project name required');

      project.name = name;
      project.icon = document.getElementById('editProjectIcon').value.trim() || '📁';
      project.color = document.getElementById('editProjectColor').value || '#6366f1';
      project.privacy = document.getElementById('editProjectPrivacy').value || 'personal';

      // Only upper mgmt can change visibilityRole; others preserve the existing value.
      const currentUser = Store.getCurrentUser();
      if (getRoleLevel(currentUser.role) >= 4) {
        const visSel = document.getElementById('editProjectVisibilityRole');
        if (visSel) project.visibilityRole = visSel.value || 'everyone';
      }

      Store.save();
      this.cancelProjectEdit();
      this.route();
      UI.showToast('Project updated');
    },

    deleteProject() {
      const project = Store.getProject(State.currentProjectId);
      if (!project) return;

      if (!confirm(`Delete project "${project.name}"? Tasks will be unassigned.`)) return;

      // Snapshot project + the pid fields of every affected task so we can restore.
      const projectSnapshot = JSON.parse(JSON.stringify(project));
      const projectIndex = Store.projects.indexOf(project);
      const affectedTaskIds = Store.items.filter(i => i.pid === project.id).map(i => i.id);

      Store.projects.splice(projectIndex, 1);
      Store.items.forEach(i => { if (i.pid === project.id) i.pid = null; });

      Store.saveDebounced('projects', 'items');
      this.navigateTo('tasks', 'all');

      UI.showToast(`Project "${project.name}" deleted`, {
        label: 'Undo',
        onClick: () => {
          Store.projects.splice(Math.min(projectIndex, Store.projects.length), 0, projectSnapshot);
          const idSet = new Set(affectedTaskIds);
          Store.items.forEach(i => { if (idSet.has(i.id)) i.pid = projectSnapshot.id; });
          Store.saveDebounced('projects', 'items');
          Logic.navigateTo('project', null, projectSnapshot.id);
          UI.showToast('Project restored');
        }
      });
    },

    // Add User Modal
    openAddUserModal() {
      UI.renderTeamSelects();
      document.getElementById('newUserName').value = '';
      document.getElementById('newUserEmail').value = '';
      document.getElementById('newUserRole').value = 'employee';
      document.getElementById('newUserReportsTo').value = '';
      
      // Populate shift dropdown
      const shiftSelect = document.getElementById('newUserShift');
      if (shiftSelect) {
        shiftSelect.innerHTML = '<option value="">No Shift</option>' + 
          Store.shifts.map(s => `<option value="${s.id}">${s.name} (${s.description})</option>`).join('');
      }
      
      document.getElementById('addUserModalOverlay').classList.add('visible');
    },

    closeAddUserModal() {
      document.getElementById('addUserModalOverlay').classList.remove('visible');
    },

    saveAddUser() {
      const name = document.getElementById('newUserName').value.trim();
      const email = document.getElementById('newUserEmail').value.trim();
      const role = document.getElementById('newUserRole').value;
      const reportsTo = document.getElementById('newUserReportsTo').value || null;

      if (!name) return UI.showToast('Name is required');

      const colors = ['#6366f1', '#ec4899', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#84cc16'];

      const newUserId = 'u' + Date.now();
      
      Store.users.push({
        id: newUserId,
        name,
        email,
        role,
        reportsTo,
        color: colors[Math.floor(Math.random() * colors.length)]
      });

      // Assign shift if selected
      const shiftId = document.getElementById('newUserShift')?.value;
      if (shiftId) {
        Store.assignShift(newUserId, shiftId, getToday());
      }

      Store.save();
      this.closeAddUserModal();
      UI.updateCurrentUserDisplay();
      this.route();
      UI.showToast('Team member added');
    },

    // Add Project Modal
    openAddProjectModal() {
      UI.renderTeamSelects();
      document.getElementById('newProjectName').value = '';
      document.getElementById('newProjectIcon').value = '📁';
      document.getElementById('newProjectColor').value = '#6366f1';
      document.getElementById('newProjectPrivacy').value = 'personal';
      document.getElementById('newProjectTeamWrapper').classList.add('hidden');

      // Visibility picker is only meaningful for upper management. For
      // everyone else the field is hidden and the saved project keeps
      // the default 'everyone' visibilityRole.
      const currentUser = Store.getCurrentUser();
      const visWrap = document.getElementById('newProjectVisibilityWrapper');
      const visSel = document.getElementById('newProjectVisibilityRole');
      if (visSel) visSel.value = 'everyone';
      if (visWrap) visWrap.classList.toggle('hidden', getRoleLevel(currentUser.role) < 4);

      document.getElementById('addProjectModalOverlay').classList.add('visible');
    },

    closeAddProjectModal() {
      document.getElementById('addProjectModalOverlay').classList.remove('visible');
    },

    saveAddProject() {
      const name = document.getElementById('newProjectName').value.trim();
      if (!name) return UI.showToast('Project name is required');

      const currentUser = Store.getCurrentUser();
      const privacy = document.getElementById('newProjectPrivacy').value;
      let teamIds = [currentUser.id];

      if (privacy === 'team') {
        teamIds = Array.from(document.getElementById('newProjectTeam').selectedOptions).map(o => o.value);
        if (!teamIds.includes(currentUser.id)) {
          teamIds.push(currentUser.id);
        }
      }

      // Only upper management can override the default visibility gate.
      const visEl = document.getElementById('newProjectVisibilityRole');
      const visibilityRole = (getRoleLevel(currentUser.role) >= 4 && visEl) ? (visEl.value || 'everyone') : 'everyone';

      Store.projects.push({
        id: 'p' + Date.now(),
        name,
        icon: document.getElementById('newProjectIcon').value.trim() || '📁',
        color: document.getElementById('newProjectColor').value || '#6366f1',
        privacy,
        visibilityRole,
        createdById: currentUser.id,
        teamIds
      });

      Store.save();
      this.closeAddProjectModal();
      UI.renderProjectSelects();
      this.route();
      UI.showToast('Project created');
    },

    setupEventListeners() {
      // User dropdown
      document.getElementById('userBadge')?.addEventListener('click', (e) => {
        e.stopPropagation();
        State.userDropdownOpen = !State.userDropdownOpen;
        document.getElementById('userDropdown')?.classList.toggle('visible', State.userDropdownOpen);
      });

      document.getElementById('userDropdown')?.addEventListener('click', (e) => {
        const item = e.target.closest('.user-dropdown-item');
        if (item && item.dataset.userId) {
          Store.currentUserId = item.dataset.userId;
          Store.save();
          State.userDropdownOpen = false;
          document.getElementById('userDropdown')?.classList.remove('visible');
          UI.updateCurrentUserDisplay();
          this.route();
        }
      });

      // Close dropdown when clicking outside
      document.addEventListener('click', () => {
        if (State.userDropdownOpen) {
          State.userDropdownOpen = false;
          document.getElementById('userDropdown').classList.remove('visible');
        }
      });

      // Sidebar navigation
      document.getElementById('sidebar')?.addEventListener('click', e => {
        const btn = e.target.closest('.sidebar-item');
        if (!btn) return;
        if (btn.id === 'resetBtn') return Store.reset();

        const view = btn.dataset.view;
        const filter = btn.dataset.filter;
        const projectId = btn.dataset.projectId;
        const notebookId = btn.dataset.notebookId;
        const userId = btn.dataset.userId;
        const assigneeId = btn.dataset.assigneeId;

        if (view === 'project' && projectId) {
          State.currentProjectId = projectId;
          this.navigateTo('project', 'all', projectId);
        } else if (view === 'notes') {
          if (notebookId) State.notesNotebookId = notebookId;
          State.notesPageId = null;
          this.navigateTo('notes', null, State.notesNotebookId || null);
        } else if (view === 'userTasks' && userId) {
          State.viewingUserId = userId;
          this.navigateTo('userTasks', 'all', userId);
        } else if (view === 'delegations') {
          this.navigateTo('delegations', filter || 'outgoing');
        } else if (view === 'shifts' || view === 'shiftSchedule') {
          this.navigateTo(view);
        } else if (view) {
          this.navigateTo(view, filter);
        }
      });

      document.getElementById('sidebar')?.addEventListener('click', e => {
        const addBookBtn = e.target.closest('#addNotebookBtn');
        if (!addBookBtn) return;
        const name = prompt('Notebook name:', 'New Notebook');
        if (name === null) return;
        const currentUser = Store.getCurrentUser();
        const created = Store.createNotebook(name, currentUser?.id || Store.currentUserId);
        State.notesNotebookId = created.notebook.id;
        State.notesPageId = created.firstPage.id;
        this.navigateTo('notes', null, created.notebook.id);
        UI.showToast('Notebook created');
      });

      // Notes workspace actions
      document.getElementById('viewNotes')?.addEventListener('click', e => {
        const trigger = e.target.closest('[data-action]');
        if (!trigger) return;
        const action = trigger.dataset.action;

        if (action === 'notes-open-notebook') {
          const notebookId = trigger.dataset.notebookId;
          if (!notebookId) return;
          State.notesNotebookId = notebookId;
          State.notesPageId = null;
          this.renderNotesPage();
          return;
        }

        if (action === 'notes-open-page') {
          const pageId = trigger.dataset.pageId;
          if (!pageId || !State.notesNotebookId) return;
          State.notesPageId = pageId;
          this.renderNotesPage();
          return;
        }

        if (action === 'notes-new-notebook') {
          const name = prompt('Notebook name:', 'New Notebook');
          if (name === null) return;
          const currentUser = Store.getCurrentUser();
          const created = Store.createNotebook(name, currentUser?.id || Store.currentUserId);
          State.notesNotebookId = created.notebook.id;
          State.notesPageId = created.firstPage.id;
          this.renderNotesPage();
          UI.showToast('Notebook created');
          return;
        }

        if (action === 'notes-rename-notebook') {
          const nb = Store.getNotebook(State.notesNotebookId);
          if (!nb) return;
          const name = prompt('Rename notebook:', nb.name || 'Untitled');
          if (name === null) return;
          Store.renameNotebook(nb.id, name);
          this.renderNotesPage();
          UI.showToast('Notebook renamed');
          return;
        }

        if (action === 'notes-new-page') {
          if (!State.notesNotebookId) return;
          const page = Store.createNotebookPage(State.notesNotebookId, 'Untitled');
          if (!page) return;
          State.notesPageId = page.id;
          this.renderNotesPage();
          UI.showToast('Page created');
          return;
        }

        if (action === 'notes-delete-page') {
          const nbId = State.notesNotebookId;
          const pageId = State.notesPageId;
          if (!nbId || !pageId) return;
          const nb = Store.getNotebook(nbId);
          if (!nb) return;
          if ((nb.pages || []).length <= 1) {
            UI.showToast('A notebook must have at least one page');
            return;
          }
          if (!confirm('Delete this page?')) return;
          Store.deleteNotebookPage(nbId, pageId);
          const next = Store.getNotebook(nbId)?.pages?.[0];
          State.notesPageId = next?.id || null;
          this.renderNotesPage();
          UI.showToast('Page deleted');
          return;
        }

        if (action === 'notes-cmd') {
          const cmd = trigger.dataset.cmd;
          if (!cmd) return;
          const editor = document.getElementById('notesEditor');
          if (!editor) return;
          editor.focus();

          // If selection was lost, put caret at end so commands still apply.
          const sel = window.getSelection();
          if (!sel || sel.rangeCount === 0) {
            const range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
            sel?.removeAllRanges();
            sel?.addRange(range);
          }

          let value = trigger.dataset.value || null;
          // formatBlock is more reliable when wrapped in angle brackets.
          if (cmd === 'formatBlock' && value) value = `<${String(value).toLowerCase()}>`;

          if (cmd === 'insertUnorderedList') {
            // Start bullets reliably even when selection is only a caret.
            const selection = window.getSelection();
            if (selection && selection.rangeCount > 0 && selection.isCollapsed) {
              const markerId = `notes-bullet-${Date.now()}`;
              document.execCommand('insertHTML', false, `<ul><li id="${markerId}"><br></li></ul>`);
              const li = document.getElementById(markerId);
              if (li) {
                const r = document.createRange();
                r.selectNodeContents(li);
                r.collapse(true);
                selection.removeAllRanges();
                selection.addRange(r);
                li.removeAttribute('id');
              }
            } else {
              // Fallback for selected text blocks.
              const ok = document.execCommand('insertUnorderedList', false, null);
              if (!ok) {
                document.execCommand('insertHTML', false, '<ul><li>List item</li></ul><p></p>');
              }
            }
          } else if (cmd === 'hiliteColor') {
            // Use explicit span wrapping so highlight is reliable and readable.
            const selection = window.getSelection();
            if (!selection || selection.rangeCount === 0) return;
            const range = selection.getRangeAt(0);
            const isDark = (document.documentElement.getAttribute('data-theme') || 'dark') === 'dark';
            const textColor = isDark ? '#f8fafc' : '#111827';
            const highlight = value || '#7c5e00';
            const selectedText = selection.toString();
            if (selectedText && selectedText.trim().length > 0) {
              const span = document.createElement('span');
              span.style.backgroundColor = highlight;
              span.style.color = textColor;
              span.style.padding = '0 2px';
              try {
                range.surroundContents(span);
              } catch (e) {
                document.execCommand('insertHTML', false, `<span style="background-color:${highlight};color:${textColor};padding:0 2px;">${selectedText}</span>`);
              }
            } else {
              document.execCommand('insertHTML', false, `<span style="background-color:${highlight};color:${textColor};padding:0 2px;">highlight</span>`);
            }
          } else {
            document.execCommand(cmd, false, value);
          }

          return;
        }
      });

      // Preserve caret/selection when clicking toolbar buttons so
      // list/format commands can target the current block reliably.
      document.getElementById('notesToolbar')?.addEventListener('mousedown', e => {
        if (e.target.closest('[data-action="notes-cmd"]')) e.preventDefault();
      });

      document.getElementById('notesPageTitle')?.addEventListener('input', e => {
        if (!State.notesNotebookId || !State.notesPageId) return;
        Store.renameNotebookPage(State.notesNotebookId, State.notesPageId, e.target.value || 'Untitled');
        UI.renderNotesSidebar();
      });

      document.getElementById('notesEditor')?.addEventListener('input', e => {
        if (!State.notesNotebookId || !State.notesPageId) return;
        clearTimeout(State._notesSaveTimer);
        State._notesSaveTimer = setTimeout(() => {
          Store.updateNotebookPageContent(State.notesNotebookId, State.notesPageId, e.target.innerHTML);
          UI.renderNotesSidebar();
        }, 180);
      });

      // Delegation filter bar
      document.getElementById('delegationFilterBar')?.addEventListener('click', e => {
        const btn = e.target.closest('.filter-btn');
        if (btn) {
          State.currentFilter = btn.dataset.filter;
          this.renderDelegationsPage();
        }
      });

      // Delegation sub-filter bar (for Delegated by Me)
      document.getElementById('delegationSubFilterBar')?.addEventListener('click', e => {
        const btn = e.target.closest('.filter-btn');
        if (btn) {
          State.delegationSubFilter = btn.dataset.subfilter;
          this.renderDelegationsPage();
        }
      });

      // Delegation sort select
      document.getElementById('delegationSortBy')?.addEventListener('change', e => {
        State.delegationSortBy = e.target.value;
        this.renderDelegationsPage();
      });

      // Add delegation button - use event delegation
      document.addEventListener('click', e => {
        if (e.target.id === 'addDelegationBtn' || e.target.closest('#addDelegationBtn')) {
          const text = document.getElementById('delegationInput')?.value.trim();
          if (!text) {
            UI.showToast('Please enter a task description', 3000);
            return;
          }

          const assigneeId = document.getElementById('delegationInputAssignee')?.value;
          if (!assigneeId) {
            UI.showToast('Please select someone to delegate to', 3000);
            return;
          }

          const type = document.getElementById('delegationInputType')?.value || 'task';
          const status = document.getElementById('delegationInputStatus')?.value || 'todo';
          const priority = document.getElementById('delegationInputPriority')?.value || 'low';
          const pidEl = document.getElementById('delegationInputProject');
          const pid = pidEl?.value || null;
          const date = document.getElementById('delegationInputDate')?.value || null;
          const time = document.getElementById('delegationInputTime')?.value || null;
          const timeEstimateEl = document.getElementById('delegationInputTimeEstimate');
          const timeEstimate = timeEstimateEl?.value ? parseInt(timeEstimateEl.value, 10) : 0;

          const currentUser = Store.getCurrentUser();
          const assignee = Store.getUser(assigneeId);

          // Create the item manually (same way as addTask)
          const newItem = {
            id: Date.now(),
            text,
            type,
            status,
            priority,
            assigneeId: assigneeId, // Keep as string to match user ID format
            createdById: currentUser.id, // Keep as string to match user ID format
            pid: pid ? parseInt(pid, 10) : null,
            date,
            time,
            recurrence: 'none',
            recurDetails: null,
            done: false,
            archived: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            dependsOn: [],
            timeEstimate,
            timeSpent: 0,
            attachments: []
          };

          Store.items.push(newItem);
          Store.addActivity(newItem.id, currentUser.id, 'created', 'Task created');
          Store.addActivity(newItem.id, currentUser.id, 'delegated', `Delegated to ${assignee?.name || 'unknown'}`);
          Store.save();

          // Clear inputs
          const delegationInput = document.getElementById('delegationInput');
          const delegationInputAssignee = document.getElementById('delegationInputAssignee');
          const delegationInputProject = document.getElementById('delegationInputProject');
          const delegationInputDate = document.getElementById('delegationInputDate');
          const delegationInputTime = document.getElementById('delegationInputTime');
          const delegationInputTimeEstimate = document.getElementById('delegationInputTimeEstimate');
          const delegationInputType = document.getElementById('delegationInputType');
          const delegationInputStatus = document.getElementById('delegationInputStatus');
          const delegationInputPriority = document.getElementById('delegationInputPriority');

          if (delegationInput) delegationInput.value = '';
          if (delegationInputAssignee) delegationInputAssignee.value = '';
          if (delegationInputProject) delegationInputProject.value = '';
          if (delegationInputDate) delegationInputDate.value = '';
          if (delegationInputTime) delegationInputTime.value = '';
          if (delegationInputTimeEstimate) delegationInputTimeEstimate.value = '';
          if (delegationInputType) delegationInputType.value = 'task';
          if (delegationInputStatus) delegationInputStatus.value = 'todo';
          if (delegationInputPriority) delegationInputPriority.value = 'low';

          this.renderDelegationsPage();
          UI.showToast('Task delegated successfully');
        }
      });

      // Delegation input - Enter key and @mention
      const delegationInput = document.getElementById('delegationInput');
      if (delegationInput) {
        delegationInput.addEventListener('keypress', e => {
          if (e.key === 'Enter') {
            document.getElementById('addDelegationBtn')?.click();
          }
        });

        // @mention functionality
        delegationInput.addEventListener('input', e => {
          const text = e.target.value;
          const cursorPos = e.target.selectionStart;
          const textBeforeCursor = text.substring(0, cursorPos);
          const match = textBeforeCursor.match(/@(\w*)$/);
          
          if (match) {
            const query = match[1].toLowerCase();
            const currentUser = Store.getCurrentUser();
            const delegable = Store.getDelegableUsers(currentUser.id);
            const matches = delegable.filter(u => 
              u.id !== currentUser.id && 
              u.name.toLowerCase().includes(query)
            );

            if (matches.length > 0) {
              // Show mention dropdown
              let mentionDropdown = document.getElementById('delegationMentionDropdown');
              if (!mentionDropdown) {
                mentionDropdown = document.createElement('div');
                mentionDropdown.id = 'delegationMentionDropdown';
                mentionDropdown.style.cssText = 'position:absolute;background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:8px;max-height:200px;overflow-y:auto;z-index:1000;box-shadow:0 4px 12px rgba(0,0,0,0.15);';
                document.body.appendChild(mentionDropdown);
              }

              mentionDropdown.innerHTML = matches.slice(0, 5).map(user => `
                <div class="mention-item" data-user-id="${user.id}" data-user-name="${escapeHtml(user.name)}" style="padding:8px;cursor:pointer;border-radius:4px;display:flex;align-items:center;gap:8px;" onmouseover="this.style.background='var(--bg-hover)'" onmouseout="this.style.background='transparent'">
                  <span class="assignee-avatar" style="background:${user.color};width:24px;height:24px;font-size:0.7rem;">${getInitials(user.name)}</span>
                  <span>${escapeHtml(user.name)}</span>
                </div>
              `).join('');

              // Position dropdown
              const rect = e.target.getBoundingClientRect();
              mentionDropdown.style.top = `${rect.bottom + 4}px`;
              mentionDropdown.style.left = `${rect.left}px`;
              mentionDropdown.style.display = 'block';

              // Handle mention selection
              mentionDropdown.querySelectorAll('.mention-item').forEach(item => {
                item.addEventListener('click', () => {
                  const userId = item.dataset.userId;
                  const userName = item.dataset.userName;
                  const startPos = textBeforeCursor.lastIndexOf('@');
                  const newText = text.substring(0, startPos) + `@${userName} ` + text.substring(cursorPos);
                  e.target.value = newText;
                  document.getElementById('delegationInputAssignee').value = userId;
                  mentionDropdown.style.display = 'none';
                  e.target.focus();
                  e.target.setSelectionRange(startPos + userName.length + 2, startPos + userName.length + 2);
                });
              });
            } else {
              const mentionDropdown = document.getElementById('delegationMentionDropdown');
              if (mentionDropdown) mentionDropdown.style.display = 'none';
            }
          } else {
            const mentionDropdown = document.getElementById('delegationMentionDropdown');
            if (mentionDropdown) mentionDropdown.style.display = 'none';
          }
        });

        // Hide mention dropdown when clicking outside
        document.addEventListener('click', (e) => {
          if (!delegationInput.contains(e.target)) {
            const mentionDropdown = document.getElementById('delegationMentionDropdown');
            if (mentionDropdown) mentionDropdown.style.display = 'none';
          }
        });
      }

      // Delegation table actions
      document.getElementById('delegationTableBody')?.addEventListener('click', e => {
        const detailsBtn = e.target.closest('[data-action="delegation-details"]');
        const editBtn = e.target.closest('[data-action="delegation-edit"]');
        const deleteBtn = e.target.closest('[data-action="delegation-delete"]');
        const reassignBtn = e.target.closest('[data-action="reassign"]');

        if (detailsBtn && detailsBtn.dataset.id) {
          const itemId = detailsBtn.dataset.id;
          State.viewingTaskDetails = parseInt(itemId, 10);
          UI.renderTaskDetailPanel(itemId);
          // Switch to timeline tab
          setTimeout(() => {
            const timelineTab = document.querySelector('[data-tab="timeline"]');
            if (timelineTab) {
              document.querySelectorAll('.task-detail-tab').forEach(t => t.classList.remove('active'));
              timelineTab.classList.add('active');
              UI.renderDelegationTimeline(itemId);
            }
          }, 100);
        }

        if (editBtn && editBtn.dataset.id) {
          const itemId = editBtn.dataset.id;
          Logic.openEditModal(itemId);
        }

        if (deleteBtn && deleteBtn.dataset.id) {
          const itemId = parseInt(deleteBtn.dataset.id, 10);
          if (confirm('Are you sure you want to delete this delegated task?')) {
            Logic.deleteTask(itemId);
            UI.renderDelegationsPage();
            UI.showToast('Task deleted');
          }
        }

        if (reassignBtn && reassignBtn.dataset.id) {
          const itemId = reassignBtn.dataset.id;
          const item = Store.items.find(i => i.id === parseInt(itemId, 10));
          if (item) {
            // Open edit modal with assignee field focused
            Logic.openEditModal(itemId);
            setTimeout(() => {
              document.getElementById('editAssignee').focus();
            }, 100);
          }
        }
      });

      // Add buttons
      document.getElementById('addProjectBtn')?.addEventListener('click', () => this.openAddProjectModal());
      
      // Add personal project button - use event delegation since it's recreated dynamically
      document.addEventListener('click', e => {
        if (e.target.id === 'addPersonalProjectBtn' || e.target.closest('#addPersonalProjectBtn')) {
          this.openAddProjectModal();
          // Set privacy to personal by default
          setTimeout(() => {
            const privacySelect = document.getElementById('newProjectPrivacy');
            const teamWrapper = document.getElementById('newProjectTeamWrapper');
            if (privacySelect) privacySelect.value = 'personal';
            if (teamWrapper) teamWrapper.classList.add('hidden');
          }, 100);
        }
      });
      
      document.getElementById('addUserBtn')?.addEventListener('click', () => this.openAddUserModal());
      document.getElementById('addTeamMemberBtn')?.addEventListener('click', () => this.openAddUserModal());

      // Privacy toggle in new project modal
      document.getElementById('newProjectPrivacy')?.addEventListener('change', (e) => {
        document.getElementById('newProjectTeamWrapper').classList.toggle('hidden', e.target.value !== 'team');
      });

      // Filter bars
      document.getElementById('filterBar')?.addEventListener('click', e => {
        const btn = e.target.closest('.filter-btn');
        if (btn) this.navigateTo('tasks', btn.dataset.filter);
      });

      document.getElementById('userFilterBar')?.addEventListener('click', e => {
        const btn = e.target.closest('.filter-btn');
        if (btn) {
          State.userTasksFilter = btn.dataset.filter;
          this.route();
        }
      });

      document.getElementById('projectFilterBar')?.addEventListener('click', e => {
        const btn = e.target.closest('.filter-btn');
        if (!btn || !btn.dataset.filter) return;
        // Same filter again — still re-render so any data changes made
        // elsewhere surface immediately, and toggle the active class in
        // one place so we never end up with a stale "active" highlight
        // that hasn't caught up to state.
        State.currentProjectFilter = btn.dataset.filter;
        document.querySelectorAll('#projectFilterBar .filter-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.filter === State.currentProjectFilter);
        });
        // Use Logic explicitly (not `this`) so the handler stays correct
        // even if re-invoked via an unexpected binding in the future.
        Logic.routeView();
      });

      // Add task buttons
      document.getElementById('addTaskBtn')?.addEventListener('click', () => this.addTask('global'));
      document.getElementById('addProjectTaskBtn')?.addEventListener('click', () => this.addTask('project'));

      // Search - debounced; only re-renders the active view (not the whole shell)
      const searchInputEl = document.getElementById('searchInput');
      if (window.CRMUIModule?.debounceInput && searchInputEl) {
        window.CRMUIModule.debounceInput(searchInputEl, (value) => {
          State.searchQuery = value || '';
          State.advancedSearchCriteria = {};
          this.routeView();
        }, 150);
      } else {
        let searchDebounceTimer = null;
        searchInputEl?.addEventListener('input', e => {
          State.searchQuery = e.target.value || '';
          State.advancedSearchCriteria = {};
          clearTimeout(searchDebounceTimer);
          searchDebounceTimer = setTimeout(() => this.routeView(), 150);
        });
      }

      // Saved Filters
      document.addEventListener('click', e => {
        if (e.target.closest('[data-action="apply-filter"]')) {
          const btn = e.target.closest('[data-action="apply-filter"]');
          const filterId = btn.dataset.filterId;
          const filter = Store.savedFilters.find(f => f.id === filterId);
          if (filter) {
            State.advancedSearchCriteria = filter.criteria;
            document.getElementById('savedFiltersModalOverlay').classList.remove('visible');
            Logic.route();
          }
        }

        if (e.target.closest('[data-action="delete-filter"]')) {
          const btn = e.target.closest('[data-action="delete-filter"]');
          const filterId = btn.dataset.filterId;
          const filter = Store.savedFilters.find(f => f.id === filterId);
          if (!filter) return;
          if (!confirm('Delete this filter?')) return;

          const snapshot = JSON.parse(JSON.stringify(filter));
          const idx = Store.savedFilters.indexOf(filter);
          Store.deleteFilter(filterId);
          UI.renderSavedFilters();
          UI.showToast(`Filter "${filter.name}" deleted`, {
            label: 'Undo',
            onClick: () => {
              Store.savedFilters.splice(Math.min(idx, Store.savedFilters.length), 0, snapshot);
              Store.saveDebounced('savedFilters');
              UI.renderSavedFilters();
              UI.showToast('Filter restored');
            }
          });
        }
      });

      // Theme toggle
      document.getElementById('themeToggle')?.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') || 'dark';
        const next = cur === 'dark' ? 'light' : 'dark';
        Store.settings.theme = next;
        Store.save();
        document.documentElement.setAttribute('data-theme', next);
      });

      // View toggles — auto-switch to a compatible filter if the current one
      // isn't supported by the chosen view mode (was: silently fell back to list)
      document.getElementById('viewToggleGroup')?.addEventListener('click', e => {
        const btn = e.target.closest('.view-toggle');
        if (!btn || btn.disabled) return;
        const mode = btn.dataset.mode;
        State.viewMode = mode;

        if (mode === 'board' && !(State.currentFilter === 'week' || State.currentFilter === 'all')) {
          State.currentFilter = 'week';
          UI.showToast('Board view shows a 7-day window — switched to This Week');
        } else if (mode === 'schedule' && State.currentFilter !== 'today') {
          State.currentFilter = 'today';
          UI.showToast('Schedule view is day-focused — switched to Today');
        }

        document.querySelectorAll('#viewToggleGroup .view-toggle').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.route();
      });

      document.getElementById('projectViewToggleGroup')?.addEventListener('click', e => {
        const btn = e.target.closest('.view-toggle');
        if (!btn || btn.disabled) return;
        State.viewMode = btn.dataset.mode;
        document.querySelectorAll('#projectViewToggleGroup .view-toggle').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.route();
      });

      // Project assignee filter — now works in every view mode (list/board/calendar/schedule)
      document.getElementById('projectAssigneeFilter')?.addEventListener('change', e => {
        State.projectAssigneeFilter = e.target.value || '';
        this.routeView();
      });

      // Project sort — now works in every view mode
      document.getElementById('projectSortBy')?.addEventListener('change', e => {
        State.projectSortBy = e.target.value || '';
        this.routeView();
      });

      // Task interactions
      const taskHandler = (e) => {
        const checkbox = e.target.closest('.task-checkbox');
        const calCheck = e.target.closest('.cal-check');
        const delBtn = e.target.closest('[data-action="delete"]');
        const editBtn = e.target.closest('[data-action="edit"]');

        if (checkbox && checkbox.dataset.id) return this.toggleTask(checkbox.dataset.id);
        if (calCheck && calCheck.dataset.id) return this.toggleTask(calCheck.dataset.id);
        if (delBtn && delBtn.dataset.id) return this.deleteTask(delBtn.dataset.id);
        if (editBtn && editBtn.dataset.id) return this.openEditModal(editBtn.dataset.id);

        if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') {
          const id = e.target.dataset.id;
          const field = e.target.dataset.field;
          if (id && field) {
            const item = Store.items.find(i => i.id === parseInt(id, 10));
            if (item) {
              const oldValue = item[field];
              const newValue = e.target.value || null;
              item[field] = newValue;
              item.updatedAt = Date.now();

              // Track changes for delegation history
              if (field === 'assigneeId' && oldValue !== item.assigneeId) {
                const newAssignee = Store.getUser(item.assigneeId);
                Store.addActivity(item.id, Store.getCurrentUser().id, 'reassigned', `Reassigned to ${newAssignee?.name || 'unknown'}`);
              }

              // Status changes: sync `done`, log activity, re-render
              if (field === 'status' && oldValue !== newValue) {
                const fromStatus = oldValue || 'todo';
                if (newValue === 'done') item.done = true;
                else if (fromStatus === 'done' && newValue !== 'done') item.done = false;
                Store.addActivity(item.id, Store.getCurrentUser().id, 'status_changed', `Status changed from ${fromStatus} to ${newValue}`);
                Store.saveDebounced('items', 'activities');
                this.route();
                return;
              }

              Store.saveDebounced('items', 'activities');
            }
          }
        }
      };

      ['tasksContainer', 'projectTasksContainer', 'userTasksContainer'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('click', taskHandler);
          el.addEventListener('change', taskHandler);
          // Keyboard activation for role=checkbox custom checkboxes
          el.addEventListener('keydown', e => {
            if (e.key !== ' ' && e.key !== 'Enter') return;
            const t = e.target;
            if (t.classList && (t.classList.contains('task-checkbox') || t.classList.contains('bulk-checkbox') || t.classList.contains('cal-check'))) {
              e.preventDefault();
              t.click();
            }
          });
        }
      });

      // ============================================================
      //        UNIFIED TEAM WORKSPACE EVENT HANDLERS
      // ------------------------------------------------------------
      // Instead of per-element listeners scattered through the mode
      // renderers, delegate all workspace clicks from the section root
      // so re-renders never lose their handlers.
      // ============================================================
      const teamSection = document.getElementById('viewTeam');

      // Persist stable workspace prefs (mode/range/sort) into settings.
      const persistTeamWorkspace = () => {
        const ws = State.teamWorkspace;
        Store.settings.teamWorkspace = {
          mode: ws.mode,
          timelineRange: ws.timelineRange,
          rowsSortBy: ws.rowsSortBy,
          rowsSortDir: ws.rowsSortDir
        };
        Store.saveDebounced('settings');
      };

      // Mode tab switching.
      teamSection?.addEventListener('click', e => {
        const tab = e.target.closest('.team-mode-tab');
        if (tab && tab.dataset.mode) {
          State.teamWorkspace.mode = tab.dataset.mode;
          persistTeamWorkspace();
          UI.renderTeamView();
          return;
        }
      });
      // Expose for other handlers (sort headers, timeline range).
      this._persistTeamWorkspace = persistTeamWorkspace;

      // Workspace-wide delegated click handler (covers every mode).
      teamSection?.addEventListener('click', e => {
        const viewBtn = e.target.closest('.view-user-tasks-btn');
        if (viewBtn?.dataset.userId) {
          this.navigateTo('userTasks', 'all', viewBtn.dataset.userId);
          return;
        }
        const delegateBtn = e.target.closest('.delegate-btn');
        if (delegateBtn?.dataset.userId) {
          State.viewingUserId = delegateBtn.dataset.userId;
          this.navigateTo('userTasks', 'all', delegateBtn.dataset.userId);
          return;
        }
        const rebalance = e.target.closest('.rebalance-btn');
        if (rebalance?.dataset.userId) {
          Logic.openRebalanceModal(rebalance.dataset.userId);
          return;
        }
        const moreBtn = e.target.closest('.team-more-btn');
        if (moreBtn?.dataset.userId) {
          this.navigateTo('userTasks', 'all', moreBtn.dataset.userId);
          return;
        }
        const chipClear = e.target.closest('.team-filter-chip');
        if (chipClear?.dataset.clear) {
          Logic.clearTeamFilter(chipClear.dataset.clear);
          return;
        }
        const taskAct = e.target.closest('.team-task-action-btn');
        if (taskAct?.dataset.taskId) {
          Logic.handleTeamTaskAction(taskAct.dataset.act, taskAct.dataset.taskId, taskAct);
          return;
        }
        // Row expand toggle.
        const expBtn = e.target.closest('.team-row-expand');
        if (expBtn?.dataset.userId) {
          const uid = expBtn.dataset.userId;
          State.teamWorkspace.rowsExpanded[uid] = !State.teamWorkspace.rowsExpanded[uid];
          UI.renderTeamRows(UI.computeTeamDataset());
          return;
        }
        // Row sort header click.
        const sortHeader = e.target.closest('th[data-sort]');
        if (sortHeader?.dataset.sort) {
          const key = sortHeader.dataset.sort;
          const ws = State.teamWorkspace;
          if (ws.rowsSortBy === key) ws.rowsSortDir = ws.rowsSortDir === 'asc' ? 'desc' : 'asc';
          else { ws.rowsSortBy = key; ws.rowsSortDir = key === 'name' ? 'asc' : 'desc'; }
          this._persistTeamWorkspace?.();
          UI.renderTeamRows(UI.computeTeamDataset());
          return;
        }
        // Timeline nav.
        if (e.target.closest('#teamTimelinePrevBtn')) {
          Logic.shiftTeamTimeline(-1); return;
        }
        if (e.target.closest('#teamTimelineNextBtn')) {
          Logic.shiftTeamTimeline(1); return;
        }
        if (e.target.closest('#teamTimelineTodayBtn')) {
          State.teamWorkspace.timelineStart = null;
          UI.renderTeamView(); return;
        }
        // Matrix cell click — drill into that member's tasks filtered by project.
        const matrixCell = e.target.closest('.team-matrix-cell');
        if (matrixCell && matrixCell.dataset.userId && matrixCell.dataset.projectId) {
          State.teamWorkspace.projectFilter = matrixCell.dataset.projectId;
          this.navigateTo('userTasks', 'all', matrixCell.dataset.userId);
          return;
        }
        // Empty-state clear.
        if (e.target.id === 'teamFilterClearBtnEmpty') {
          Logic.clearTeamFilter('all');
          return;
        }
      });

      // Workspace search (debounced).
      let teamSearchTimer = null;
      document.getElementById('teamWorkspaceSearch')?.addEventListener('input', e => {
        clearTimeout(teamSearchTimer);
        const value = e.target.value;
        teamSearchTimer = setTimeout(() => {
          State.teamWorkspace.search = value;
          UI.renderTeamView();
        }, 200);
      });

      // Timeline range select.
      teamSection?.addEventListener('change', e => {
        if (e.target.id === 'teamTimelineRange') {
          State.teamWorkspace.timelineRange = parseInt(e.target.value, 10) || 14;
          this._persistTeamWorkspace?.();
          UI.renderTeamView();
        }
      });

      // Saved views select / save / delete.
      document.getElementById('teamSavedViewSelect')?.addEventListener('change', e => {
        const id = e.target.value;
        if (!id) return;
        Logic.applyTeamSavedView(id);
      });
      document.getElementById('teamSaveViewBtn')?.addEventListener('click', () => {
        Logic.promptTeamSaveView();
      });
      document.getElementById('teamDeleteViewBtn')?.addEventListener('click', () => {
        Logic.deleteCurrentTeamSavedView();
      });

      // Team filter popover — open / close + apply / clear.
      const teamFilterBtn = document.getElementById('teamFilterSettingsBtn');
      const teamFilterPopover = document.getElementById('teamFilterPopover');
      const setTeamFilterOpen = (open) => {
        if (!teamFilterPopover) return;
        teamFilterPopover.classList.toggle('open', open);
        teamFilterPopover.setAttribute('aria-hidden', open ? 'false' : 'true');
        teamFilterBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) UI.syncTeamFilterPopover();
      };
      teamFilterBtn?.addEventListener('click', e => {
        e.stopPropagation();
        const isOpen = teamFilterPopover?.classList.contains('open');
        setTeamFilterOpen(!isOpen);
      });
      document.addEventListener('click', e => {
        if (!teamFilterPopover?.classList.contains('open')) return;
        if (e.target.closest('#teamFilterPopover') || e.target.closest('#teamFilterSettingsBtn')) return;
        setTeamFilterOpen(false);
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && teamFilterPopover?.classList.contains('open')) setTeamFilterOpen(false);
      });
      document.getElementById('teamFilterApplyBtn')?.addEventListener('click', () => {
        State.teamRoleFilter = document.getElementById('teamFilterRole')?.value || '';
        State.teamShiftFilter = document.getElementById('teamFilterShift')?.value || '';
        State.teamWorkspace.projectFilter = document.getElementById('teamFilterProject')?.value || '';
        State.teamOnlyReports = !!document.getElementById('teamFilterOnlyReports')?.checked;
        State.teamHideEmpty = !!document.getElementById('teamFilterHideEmpty')?.checked;
        State.teamWorkspace.overloadedOnly = !!document.getElementById('teamFilterOverloadedOnly')?.checked;
        setTeamFilterOpen(false);
        UI.renderTeamView();
        UI.showToast('Team filters applied');
      });
      document.getElementById('teamFilterClearBtn')?.addEventListener('click', () => {
        Logic.clearTeamFilter('all');
      });

      // Project page — health strip / team utilization / project team view
      // re-use the same rebalance/delegate/view button contracts as the
      // Team Workspace, so we delegate on the project section too.
      const projectSection = document.getElementById('viewProject');
      projectSection?.addEventListener('click', e => {
        const rebalance = e.target.closest('.rebalance-btn');
        if (rebalance?.dataset.userId) { Logic.openRebalanceModal(rebalance.dataset.userId); return; }
        const viewBtn = e.target.closest('.view-user-tasks-btn');
        if (viewBtn?.dataset.userId) { this.navigateTo('userTasks', 'all', viewBtn.dataset.userId); return; }
        const delegateBtn = e.target.closest('.delegate-btn');
        if (delegateBtn?.dataset.userId) {
          State.viewingUserId = delegateBtn.dataset.userId;
          this.navigateTo('userTasks', 'all', delegateBtn.dataset.userId);
          return;
        }
        const moreBtn = e.target.closest('.team-more-btn');
        if (moreBtn?.dataset.userId) { this.navigateTo('userTasks', 'all', moreBtn.dataset.userId); return; }
        const utilCell = e.target.closest('.project-util-cell');
        if (utilCell?.dataset.userId) { this.navigateTo('userTasks', 'all', utilCell.dataset.userId); return; }
        const taskAct = e.target.closest('.team-task-action-btn');
        if (taskAct?.dataset.taskId) { Logic.handleTeamTaskAction(taskAct.dataset.act, taskAct.dataset.taskId, taskAct); return; }
      });

      // Timeline drag-and-drop (reassign + reschedule).
      teamSection?.addEventListener('dragstart', e => {
        const pill = e.target.closest('.team-timeline-pill');
        if (!pill?.dataset.taskId) return;
        try {
          e.dataTransfer.setData('text/plain', pill.dataset.taskId);
          e.dataTransfer.setData('application/x-crm-task', pill.dataset.taskId);
          e.dataTransfer.effectAllowed = 'move';
        } catch (err) {}
        pill.classList.add('dragging');
      });
      teamSection?.addEventListener('dragend', e => {
        const pill = e.target.closest('.team-timeline-pill');
        if (pill) pill.classList.remove('dragging');
      });
      teamSection?.addEventListener('dragover', e => {
        const drop = e.target.closest('.team-timeline-drop');
        if (!drop) return;
        e.preventDefault();
        drop.classList.add('task-drop-target');
      });
      teamSection?.addEventListener('dragleave', e => {
        const drop = e.target.closest('.team-timeline-drop');
        if (drop) drop.classList.remove('task-drop-target');
      });
      teamSection?.addEventListener('drop', e => {
        const drop = e.target.closest('.team-timeline-drop');
        if (!drop) return;
        e.preventDefault();
        drop.classList.remove('task-drop-target');
        let taskId = '';
        try { taskId = e.dataTransfer.getData('application/x-crm-task') || e.dataTransfer.getData('text/plain'); } catch (err) {}
        if (!taskId) return;
        Logic.applyTimelineDrop(parseInt(taskId, 10) || taskId, drop.dataset.userId, drop.dataset.date);
      });

      // Back buttons
      document.getElementById('backToTasksBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      document.getElementById('backFromTeamBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      document.getElementById('backFromUserTasksBtn')?.addEventListener('click', () => this.navigateTo('team'));
      document.getElementById('backFromSettingsBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      document.getElementById('backFromDelegationsBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      document.getElementById('backFromShiftsBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      document.getElementById('backFromScheduleBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      document.getElementById('backFromWorkloadBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      document.getElementById('backFromDashboardBtn')?.addEventListener('click', () => this.navigateTo('tasks', 'all'));
      
      // Show dashboard button for managers/leads
      const dashboardUser = Store.getCurrentUser();
      const dashboardBtn = document.getElementById('dashboardSidebarBtn');
      if (dashboardBtn && getRoleLevel(dashboardUser.role) >= 2) {
        dashboardBtn.style.display = 'flex';
      }

      // Project edit
      document.getElementById('editProjectBtn')?.addEventListener('click', () => this.startProjectEdit());
      document.getElementById('cancelEditBtn')?.addEventListener('click', () => this.cancelProjectEdit());
      document.getElementById('saveProjectBtn')?.addEventListener('click', () => this.saveProjectEdit());
      document.getElementById('deleteProjectBtn')?.addEventListener('click', () => this.deleteProject());

      // Settings — only upper mgmt can flip the "show all tasks" global override.
      document.getElementById('toggleShowAllTasks')?.addEventListener('click', (e) => {
        const u = Store.getCurrentUser();
        if (getRoleLevel(u?.role) < 4) {
          UI.showToast('Only upper management can change this setting');
          return;
        }
        Store.settings.showAllProjectTasks = !Store.settings.showAllProjectTasks;
        e.target.classList.toggle('active', Store.settings.showAllProjectTasks);
        Store.saveDebounced('settings');
      });

      document.getElementById('saveSettingsBtn')?.addEventListener('click', () => {
        Store.settings.startHour = parseInt(document.getElementById('settingStartHour').value, 10);
        Store.settings.endHour = parseInt(document.getElementById('settingEndHour').value, 10);
        Store.settings.theme = document.getElementById('settingTheme').value;
        Store.save();
        document.documentElement.setAttribute('data-theme', Store.settings.theme);
        UI.showToast('Settings saved');
        this.route();
      });

      // Edit modal
      document.getElementById('closeEditModalBtn')?.addEventListener('click', () => this.closeEditModal());
      document.getElementById('cancelEditModalBtn')?.addEventListener('click', () => this.closeEditModal());
      document.getElementById('saveEditModalBtn')?.addEventListener('click', () => this.saveEditModal());
      document.getElementById('deleteFromModalBtn')?.addEventListener('click', () => {
        this.closeEditModal();
        this.deleteTask(State.editingItemId);
      });
      document.getElementById('editModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'editModalOverlay') this.closeEditModal();
      });
      document.getElementById('editRecurrence')?.addEventListener('change', () => {
        syncRecurUI(
          document.getElementById('editRecurrence'),
          document.getElementById('editRecurOptions'),
          document.getElementById('editRecurWeekly'),
          document.getElementById('editRecurMonthly')
        );
      });

      // Add user modal
      document.getElementById('closeAddUserModalBtn')?.addEventListener('click', () => this.closeAddUserModal());
      document.getElementById('cancelAddUserBtn')?.addEventListener('click', () => this.closeAddUserModal());
      document.getElementById('saveAddUserBtn')?.addEventListener('click', () => this.saveAddUser());
      document.getElementById('addUserModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'addUserModalOverlay') this.closeAddUserModal();
      });

      // Add project modal
      document.getElementById('closeAddProjectModalBtn')?.addEventListener('click', () => this.closeAddProjectModal());
      document.getElementById('cancelAddProjectBtn')?.addEventListener('click', () => this.closeAddProjectModal());
      document.getElementById('saveAddProjectBtn')?.addEventListener('click', () => this.saveAddProject());
      document.getElementById('addProjectModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'addProjectModalOverlay') this.closeAddProjectModal();
      });

      // Delegate button
      document.getElementById('delegateToUserBtn')?.addEventListener('click', () => {
        const user = Store.getUser(State.viewingUserId);
        if (user) {
          document.getElementById('inputAssignee').value = user.id;
          this.navigateTo('tasks', 'all');
          document.getElementById('taskInput').focus();
        }
      });

      // Group collapse
      document.addEventListener('click', e => {
        const header = e.target.closest('.task-group-header');
        if (!header) return;
        const group = header.closest('.task-group');
        if (group) group.classList.toggle('collapsed');
      });

      // NEW FEATURES EVENT HANDLERS

      // Notifications
      document.getElementById('notificationBell')?.addEventListener('click', () => {
        const panel = document.getElementById('notificationPanel');
        panel?.classList.toggle('visible');
        UI.renderNotifications();
      });

      document.getElementById('closeNotificationPanel')?.addEventListener('click', () => {
        document.getElementById('notificationPanel')?.classList.remove('visible');
      });

      document.getElementById('markAllReadBtn')?.addEventListener('click', () => {
        Store.markAllNotificationsRead(Store.getCurrentUser().id);
        UI.renderNotifications();
      });

      document.getElementById('notificationList')?.addEventListener('click', e => {
        const item = e.target.closest('.notification-item');
        if (item && item.dataset.id) {
          Store.markNotificationRead(item.dataset.id);
          if (item.dataset.itemId) {
            UI.renderTaskDetailPanel(item.dataset.itemId);
            document.getElementById('notificationPanel').classList.remove('visible');
          }
          UI.renderNotifications();
        }
      });

      // Task Detail Panel
      document.getElementById('closeTaskDetail')?.addEventListener('click', () => {
        document.getElementById('taskDetailPanel').classList.remove('visible');
        State.viewingTaskDetails = null;
      });

      document.querySelectorAll('.task-detail-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('.task-detail-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          if (State.viewingTaskDetails) {
            UI.renderTaskDetailTab(Store.items.find(i => i.id === State.viewingTaskDetails), tab.dataset.tab);
          }
        });
      });

      // Comments
      document.addEventListener('click', e => {
        if (e.target.id === 'addCommentBtn' || e.target.closest('#addCommentBtn')) {
          const btn = e.target.closest('#addCommentBtn') || e.target;
          const itemId = btn.dataset.itemId;
          const input = document.getElementById('newCommentInput');
          if (input && input.value.trim()) {
            Store.addComment(itemId, Store.getCurrentUser().id, input.value);
            input.value = '';
            UI.renderTaskDetailTab(Store.items.find(i => i.id === parseInt(itemId, 10)), 'comments');
          }
        }
      });

      // Attachments
      document.getElementById('addAttachmentBtn')?.addEventListener('click', () => {
        document.getElementById('attachmentFileInput').click();
      });

      document.getElementById('attachmentFileInput')?.addEventListener('change', e => {
        const files = Array.from(e.target.files);
        const itemId = document.getElementById('addAttachmentBtn')?.dataset.itemId;
        if (!itemId) return;

        files.forEach(file => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const item = Store.items.find(i => i.id === parseInt(itemId, 10));
            if (item) {
              if (!item.attachments) item.attachments = [];
              item.attachments.push({
                name: file.name,
                size: file.size,
                type: file.type,
                url: event.target.result,
                uploadedAt: Date.now()
              });
              Store.addActivity(item.id, Store.getCurrentUser().id, 'attachment_added', `Added "${file.name}"`);
              Store.save();
              UI.renderTaskDetailTab(item, 'attachments');
            }
          };
          reader.readAsDataURL(file);
        });
      });

      document.addEventListener('click', e => {
        if (e.target.classList.contains('attachment-remove')) {
          const itemId = e.target.dataset.itemId;
          const idx = parseInt(e.target.dataset.attachmentIdx, 10);
          const item = Store.items.find(i => i.id === parseInt(itemId, 10));
          if (item && item.attachments) {
            item.attachments.splice(idx, 1);
            Store.save();
            UI.renderTaskDetailTab(item, 'attachments');
          }
        }
      });

      // Time Tracking
      document.addEventListener('click', e => {
        if (e.target.id === 'saveTimeEstimateBtn') {
          const itemId = e.target.dataset.itemId;
          const value = parseInt(document.getElementById('timeEstimateInput').value, 10) || 0;
          const item = Store.items.find(i => i.id === parseInt(itemId, 10));
          if (item) {
            item.timeEstimate = value;
            Store.addActivity(item.id, Store.getCurrentUser().id, 'time_estimate_changed', `Time estimate set to ${value} minutes`);
            Store.save();
            UI.renderTaskDetailTab(item, 'time');
            this.route();
          }
        }
        if (e.target.id === 'saveTimeSpentBtn') {
          const itemId = e.target.dataset.itemId;
          const value = parseInt(document.getElementById('timeSpentInput').value, 10) || 0;
          const item = Store.items.find(i => i.id === parseInt(itemId, 10));
          if (item) {
            item.timeSpent = value;
            Store.addActivity(item.id, Store.getCurrentUser().id, 'time_spent_changed', `Time spent set to ${value} minutes`);
            Store.save();
            UI.renderTaskDetailTab(item, 'time');
            this.route();
          }
        }
      });

      // Bulk Selection
      document.getElementById('bulkSelectBtn')?.addEventListener('click', () => {
        State.selectedTasks = State.selectedTasks.length > 0 ? [] : [];
        const bar = document.getElementById('bulkActionsBar');
        if (bar) bar.style.display = State.selectedTasks.length > 0 ? 'flex' : 'none';
        this.route();
      });

      document.addEventListener('click', e => {
        if (e.target.closest('.bulk-checkbox')) {
          const checkbox = e.target.closest('.bulk-checkbox');
          const id = parseInt(checkbox.dataset.id, 10);
          const idx = State.selectedTasks.indexOf(id);
          if (idx >= 0) {
            State.selectedTasks.splice(idx, 1);
          } else {
            State.selectedTasks.push(id);
          }
          const bar = document.getElementById('bulkActionsBar');
          if (bar) bar.style.display = State.selectedTasks.length > 0 ? 'flex' : 'none';
          document.getElementById('bulkSelectedCount').textContent = State.selectedTasks.length;
          this.route();
        }

        // Quick Reassign
        if (e.target.closest('[data-action="quick-reassign"]')) {
          const badge = e.target.closest('[data-action="quick-reassign"]');
          const itemId = parseInt(badge.dataset.id, 10);
          const item = Store.items.find(i => i.id === itemId);
          if (!item) return;

          // Show quick reassign menu
          const existing = document.querySelector('.quick-reassign-menu.visible');
          if (existing) existing.remove();

          const menu = document.createElement('div');
          menu.className = 'quick-reassign-menu visible';
          menu.style.position = 'fixed';
          menu.style.top = (badge.getBoundingClientRect().bottom + 5) + 'px';
          menu.style.left = badge.getBoundingClientRect().left + 'px';

          const currentUser = Store.getCurrentUser();
          const delegable = Store.getDelegableUsers(currentUser.id);
          
          // Calculate workload for each user
          const workloads = delegable.map(u => {
            const tasks = Store.items.filter(i => i.assigneeId === u.id && !i.done && !i.archived).length;
            return { user: u, tasks };
          }).sort((a, b) => a.tasks - b.tasks);

          menu.innerHTML = `
            <div class="quick-reassign-header">Reassign to:</div>
            ${workloads.map(w => `
              <div class="quick-reassign-item" data-item-id="${itemId}" data-user-id="${w.user.id}">
                <span class="assignee-avatar" style="background:${w.user.color};width:24px;height:24px;font-size:0.7rem;">${getInitials(w.user.name)}</span>
                <span>${escapeHtml(w.user.name)}</span>
                <span class="quick-reassign-item-workload">${w.tasks} tasks</span>
              </div>
            `).join('')}
          `;

          document.body.appendChild(menu);

          // Close on click outside
          setTimeout(() => {
            document.addEventListener('click', function closeMenu(e2) {
              if (!menu.contains(e2.target)) {
                menu.remove();
                document.removeEventListener('click', closeMenu);
              }
            });
          }, 100);
        }

        // Handle reassign selection
        if (e.target.closest('.quick-reassign-item')) {
          const menuItem = e.target.closest('.quick-reassign-item');
          const itemId = parseInt(menuItem.dataset.itemId, 10);
          const userId = menuItem.dataset.userId;
          const item = Store.items.find(i => i.id === itemId);
          
          if (item) {
            const oldAssignee = Store.getUser(item.assigneeId);
            const newAssignee = Store.getUser(userId);
            item.assigneeId = userId;
            item.updatedAt = Date.now();
            Store.addActivity(itemId, Store.getCurrentUser().id, 'reassigned', `Reassigned from ${oldAssignee?.name || 'unassigned'} to ${newAssignee?.name}`);
            Store.save();
            UI.showToast(`Reassigned to ${newAssignee?.name}`);
            Logic.route();
          }

          // Remove menu
          const menu = document.querySelector('.quick-reassign-menu');
          if (menu) menu.remove();
        }
      });

      document.getElementById('bulkCancelBtn')?.addEventListener('click', () => {
        State.selectedTasks = [];
        document.getElementById('bulkActionsBar').style.display = 'none';
        this.route();
      });

      document.getElementById('bulkDeleteBtn')?.addEventListener('click', () => {
        if (State.selectedTasks.length === 0) return;
        const count = State.selectedTasks.length;
        if (!confirm(`Delete ${count} selected task(s)?`)) return;

        // Snapshot with original indexes so Undo can restore order.
        const idSet = new Set(State.selectedTasks);
        const snapshots = [];
        for (let i = 0; i < Store.items.length; i++) {
          if (idSet.has(Store.items[i].id)) {
            snapshots.push({ index: i, item: JSON.parse(JSON.stringify(Store.items[i])) });
          }
        }
        Store.items = Store.items.filter(it => !idSet.has(it.id));
        State.selectedTasks = [];
        document.getElementById('bulkActionsBar').style.display = 'none';
        Store.saveDebounced('items');
        this.route();

        UI.showToast(`${count} task(s) deleted`, {
          label: 'Undo',
          onClick: () => {
            // Reinsert in ascending original index so earlier items don't shift later ones.
            snapshots.sort((a, b) => a.index - b.index);
            snapshots.forEach(s => {
              Store.items.splice(Math.min(s.index, Store.items.length), 0, s.item);
            });
            Store.saveDebounced('items');
            Logic.route();
            UI.showToast(`${count} task(s) restored`);
          }
        });
      });

      // Bulk Actions
      ['bulkStatus', 'bulkPriority', 'bulkAssignee', 'bulkProject'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('change', () => {
            if (State.selectedTasks.length === 0) return;
            const updates = {};
            if (id === 'bulkStatus' && el.value) updates.status = el.value;
            if (id === 'bulkPriority' && el.value) updates.priority = el.value;
            if (id === 'bulkAssignee' && el.value) updates.assigneeId = el.value;
            if (id === 'bulkProject' && el.value) updates.pid = el.value;
            if (Object.keys(updates).length > 0) {
              Store.bulkUpdate(State.selectedTasks, updates);
              State.selectedTasks = [];
              document.getElementById('bulkActionsBar').style.display = 'none';
              this.route();
              UI.showToast('Tasks updated');
            }
          });
        }
      });

      // Templates
      UI.renderTemplates();
      ['inputTemplate', 'projectInputTemplate'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('change', () => {
            if (el.value) {
              const isProject = id.includes('project');
              const template = Store.templates.find(t => t.id === el.value);
              if (template) {
                if (isProject) {
                  document.getElementById('projectTaskInput').value = template.name;
                  document.getElementById('projectInputType').value = template.type;
                  document.getElementById('projectInputPriority').value = template.priority;
                  if (template.time) document.getElementById('projectInputTime').value = template.time;
                  if (template.timeEstimate) document.getElementById('projectInputTimeEstimate').value = template.timeEstimate;
                } else {
                  document.getElementById('taskInput').value = template.name;
                  document.getElementById('inputType').value = template.type;
                  document.getElementById('inputPriority').value = template.priority;
                  if (template.time) document.getElementById('inputTime').value = template.time;
                  if (template.timeEstimate) document.getElementById('inputTimeEstimate').value = template.timeEstimate;
                }
                el.value = '';
              }
            }
          });
        }
      });

      // Show Team Tasks filter for managers/leads
      const currentUser = Store.getCurrentUser();
      const hasTeam = Store.getSubordinates(currentUser.id).length > 0 || getRoleLevel(currentUser.role) >= 3;
      const teamTasksBtn = document.getElementById('teamTasksFilterBtn');
      if (teamTasksBtn && hasTeam) {
        teamTasksBtn.style.display = 'inline-block';
      }

      // Saved Filters button
      document.getElementById('savedFiltersBtn')?.addEventListener('click', () => {
        UI.renderSavedFilters();
        document.getElementById('savedFiltersModalOverlay')?.classList.add('visible');
      });

      document.getElementById('closeSavedFiltersBtn')?.addEventListener('click', () => {
        document.getElementById('savedFiltersModalOverlay')?.classList.remove('visible');
      });

      document.getElementById('savedFiltersModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'savedFiltersModalOverlay') {
          document.getElementById('savedFiltersModalOverlay')?.classList.remove('visible');
        }
      });

      // Clear search button
      const updateClearSearchBtn = () => {
        const hasSearch = State.searchQuery || Object.keys(State.advancedSearchCriteria).some(k => State.advancedSearchCriteria[k]);
        document.getElementById('clearSearchBtn').style.display = hasSearch ? 'inline-block' : 'none';
      };

      document.getElementById('clearSearchBtn')?.addEventListener('click', () => {
        State.searchQuery = '';
        State.advancedSearchCriteria = {};
        document.getElementById('searchInput').value = '';
        updateClearSearchBtn();
        Logic.route();
      });

      // Update clear button visibility on route/routeView
      Logic.originalRoute = Logic.route;
      Logic.route = function() {
        Logic.originalRoute.call(this);
        updateClearSearchBtn();
      };
      Logic.originalRouteView = Logic.routeView;
      Logic.routeView = function() {
        Logic.originalRouteView.call(this);
        updateClearSearchBtn();
      };

      // Workload Chart
      document.getElementById('workloadStatCard')?.addEventListener('click', () => {
        document.getElementById('workloadModalOverlay').classList.add('visible');
        setTimeout(() => UI.renderWorkloadChart(), 100);
      });

      document.getElementById('closeWorkloadModalBtn')?.addEventListener('click', () => {
        document.getElementById('workloadModalOverlay').classList.remove('visible');
      });

      document.getElementById('workloadModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'workloadModalOverlay') {
          document.getElementById('workloadModalOverlay').classList.remove('visible');
        }
      });

      // Task Detail Button
      document.addEventListener('click', e => {
        if (e.target.closest('[data-action="details"]') || e.target.closest('[data-action="delegation-details"]')) {
          const btn = e.target.closest('[data-action="details"]') || e.target.closest('[data-action="delegation-details"]');
          const itemId = parseInt(btn.dataset.id, 10);
          State.viewingTaskDetails = itemId;
          UI.renderTaskDetailPanel(itemId);
        }
      });

      // NOTE: Status field updates are handled in `taskHandler` above (merged to avoid
      // double-save/double-render). Left as intentional comment so future search still finds it.

      // Initialize notifications on load
      UI.renderNotifications();

      // SHIFT MANAGEMENT EVENT HANDLERS

      // Shift management button
      // Manage shifts button - use event delegation since it may be recreated
      document.addEventListener('click', e => {
        if (e.target.id === 'manageShiftsBtn' || e.target.closest('#manageShiftsBtn')) {
          const currentUser = Store.getCurrentUser();
          // Only allow managers and above to manage shifts
          if (getRoleLevel(currentUser.role) < 2) {
            UI.showToast('You do not have permission to manage shifts', 3000);
            return;
          }
          const dateEl = document.getElementById('shiftAssignDate');
          if (dateEl) dateEl.value = getToday();
          UI.renderShiftManagement();
          document.getElementById('shiftManagementOverlay')?.classList.add('visible');
        }
      });

      document.getElementById('closeShiftManagementBtn')?.addEventListener('click', () => {
        document.getElementById('shiftManagementOverlay')?.classList.remove('visible');
      });

      document.getElementById('shiftManagementOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'shiftManagementOverlay') {
          document.getElementById('shiftManagementOverlay')?.classList.remove('visible');
        }
      });

      document.getElementById('cancelShiftManagementBtn')?.addEventListener('click', () => {
        document.getElementById('shiftManagementOverlay')?.classList.remove('visible');
      });

      // ============================================================
      //           SHIFT WORKSPACE EVENT HANDLERS
      // ------------------------------------------------------------
      // Delegated handlers so re-renders never drop listeners.
      // Covers mode tabs, filter bar, date nav, bulk bar, DnD for
      // both Day mode (user card → shift group) and Week mode
      // (shift chip → different day / member row).
      // ============================================================
      const shiftSection = document.getElementById('viewShifts');

      // ----- Mode tabs + header buttons ------------------------------
      shiftSection?.addEventListener('click', e => {
        const tab = e.target.closest('.shift-ws-mode-tab');
        if (tab?.dataset.mode) {
          State.shiftWorkspace.mode = tab.dataset.mode;
          State.shiftWorkspace.selectedUsers = [];
          this._persistShiftWorkspace?.();
          UI.renderShiftBoard();
          return;
        }
        if (e.target.closest('#shiftWsTodayBtn')) {
          const ws = State.shiftWorkspace;
          ws.date = getToday();
          ws.weekStart = UI.getMondayIso(new Date());
          UI.renderShiftBoard();
          return;
        }
        if (e.target.closest('#shiftWsPrevBtn')) { this.shiftPrevPeriod(); return; }
        if (e.target.closest('#shiftWsNextBtn')) { this.shiftNextPeriod(); return; }
        if (e.target.closest('#shiftWsWeekPrev')) { this.shiftPrevPeriod(7); return; }
        if (e.target.closest('#shiftWsWeekNext')) { this.shiftNextPeriod(7); return; }
        if (e.target.closest('#shiftWsWeekToday')) {
          State.shiftWorkspace.weekStart = UI.getMondayIso(new Date());
          UI.renderShiftBoard();
          return;
        }
        if (e.target.closest('#shiftWsManageBtn')) {
          UI.renderShiftManagement();
          document.getElementById('shiftManagementOverlay')?.classList.add('visible');
          return;
        }
        // Active filter chip clear.
        const chip = e.target.closest('.shift-ws-chip');
        if (chip?.dataset.clear) { this.clearShiftFilter(chip.dataset.clear); return; }

        // Group-level actions (Day mode).
        const groupSelAll = e.target.closest('.shift-ws-group-select-all');
        if (groupSelAll?.dataset.shiftId) { this.selectAllInShift(groupSelAll.dataset.shiftId); return; }
        const groupCopy = e.target.closest('.shift-ws-group-copy');
        if (groupCopy?.dataset.shiftId) { this.copyShiftRosterForward(groupCopy.dataset.shiftId); return; }

        // Per-user pattern button.
        const patternBtn = e.target.closest('.shift-ws-pattern-btn');
        if (patternBtn?.dataset.userId) { this.openShiftPatternModal(patternBtn.dataset.userId); return; }

        // Per-user "log callback" button — pre-fills assignee + shift.
        const cbBtn = e.target.closest('.shift-ws-callback-btn');
        if (cbBtn?.dataset.userId) {
          const date = State.shiftWorkspace.date || getToday();
          const sh = Store.getUserShift(cbBtn.dataset.userId, date);
          this.openCallbackModal({
            assigneeId: cbBtn.dataset.userId,
            shiftDate: date,
            shiftId: sh ? sh.id : ''
          });
          return;
        }

        // Week-mode cell click → quick-assign popover.
        const weekCell = e.target.closest('.shift-ws-week-drop');
        if (weekCell && !e.target.closest('.shift-ws-week-chip')) {
          this.openShiftQuickAssign(weekCell, weekCell.dataset.userId, weekCell.dataset.date);
          return;
        }
        // Week chip click (not via drag) does nothing extra; the cell handler catches it.

        // Coverage column click → drill into that day.
        const covCol = e.target.closest('.shift-ws-coverage-col');
        if (covCol?.dataset.date) {
          State.shiftWorkspace.mode = 'day';
          State.shiftWorkspace.date = covCol.dataset.date;
          this._persistShiftWorkspace?.();
          UI.renderShiftBoard();
          return;
        }

        // View-tasks button still uses .view-user-tasks-btn class handled
        // by the global team handler / this section catches role-only clicks.
        const viewBtn = e.target.closest('.view-user-tasks-btn');
        if (viewBtn?.dataset.userId) { this.navigateTo('userTasks', 'all', viewBtn.dataset.userId); return; }

        // Bulk bar buttons.
        if (e.target.id === 'shiftWsBulkApply') { this.applyShiftBulkAssign(); return; }
        if (e.target.id === 'shiftWsBulkClear') {
          State.shiftWorkspace.selectedUsers = [];
          UI.renderShiftBoard();
          return;
        }
        if (e.target.id === 'shiftWsCopyForwardBtn') { this.copyShiftsForward(); return; }
      });

      // ----- Filter bar changes (search, role, shift, unassigned) ---
      let shiftWsSearchTimer = null;
      document.getElementById('shiftWsSearch')?.addEventListener('input', e => {
        clearTimeout(shiftWsSearchTimer);
        const v = e.target.value;
        shiftWsSearchTimer = setTimeout(() => {
          State.shiftWorkspace.search = v;
          UI.renderShiftBoard();
        }, 180);
      });
      shiftSection?.addEventListener('change', e => {
        if (e.target.id === 'shiftWsRole') {
          State.shiftWorkspace.roleFilter = e.target.value;
          UI.renderShiftBoard();
        } else if (e.target.id === 'shiftWsShiftFilter') {
          State.shiftWorkspace.shiftFilter = e.target.value;
          UI.renderShiftBoard();
        } else if (e.target.id === 'shiftWsUnassigned') {
          State.shiftWorkspace.showUnassignedOnly = !!e.target.checked;
          UI.renderShiftBoard();
        } else if (e.target.id === 'shiftWsDate') {
          const ws = State.shiftWorkspace;
          if (ws.mode === 'week' || ws.mode === 'coverage') {
            ws.weekStart = UI.getMondayIso(new Date(e.target.value + 'T00:00:00'));
          } else {
            ws.date = e.target.value;
          }
          UI.renderShiftBoard();
        } else if (e.target.classList?.contains('shift-ws-user-check')) {
          const uid = e.target.dataset.userId;
          const set = new Set(State.shiftWorkspace.selectedUsers || []);
          if (e.target.checked) set.add(uid); else set.delete(uid);
          State.shiftWorkspace.selectedUsers = Array.from(set);
          UI.syncShiftBulkBar();
          // Toggle row/card highlight without a full re-render.
          e.target.closest('.shift-ws-user-card, .shift-ws-week-row')?.classList.toggle('selected', e.target.checked);
        } else if (e.target.classList?.contains('shift-ws-user-shift-select')) {
          const uid = e.target.dataset.userId;
          const shiftId = e.target.value;
          const date = State.shiftWorkspace.date || getToday();
          if (shiftId) {
            Store.assignShift(uid, shiftId, date);
            UI.showToast(`Assigned ${Store.getUser(uid)?.name || 'member'} to ${Store.getShift(shiftId)?.name}`);
          } else {
            const asg = Store.shiftAssignments.find(sa =>
              sa.userId === uid && sa.startDate <= date && (!sa.endDate || sa.endDate >= date)
            );
            if (asg) { Store.removeShiftAssignment(asg.id); UI.showToast('Shift removed'); }
          }
          UI.renderShiftBoard();
          UI.renderCurrentShiftInfo();
        }
      });

      // ----- Drag and drop: user cards (Day) and shift chips (Week) --
      let sbDragUser = null, sbDragDate = null, sbDragShift = null, sbDragKind = null;
      shiftSection?.addEventListener('dragstart', e => {
        const chip = e.target.closest('.shift-ws-week-chip');
        if (chip) {
          sbDragKind = 'chip';
          sbDragUser = chip.dataset.userId;
          sbDragDate = chip.dataset.date;
          sbDragShift = chip.dataset.shiftId;
          chip.classList.add('dragging');
          try {
            e.dataTransfer.setData('text/plain', `chip:${sbDragUser}:${sbDragDate}:${sbDragShift}`);
            e.dataTransfer.effectAllowed = 'move';
          } catch (_) {}
          return;
        }
        const card = e.target.closest('.shift-ws-user-card');
        if (card) {
          sbDragKind = 'user';
          sbDragUser = card.dataset.userId;
          card.classList.add('dragging');
          try {
            e.dataTransfer.setData('text/plain', `user:${sbDragUser}`);
            e.dataTransfer.effectAllowed = 'move';
          } catch (_) {}
        }
      });
      shiftSection?.addEventListener('dragover', e => {
        const drop = e.target.closest('.shift-ws-drop, .shift-ws-week-drop');
        if (!drop) return;
        e.preventDefault();
        drop.classList.add('shift-ws-drop-target');
      });
      shiftSection?.addEventListener('dragleave', e => {
        const drop = e.target.closest('.shift-ws-drop, .shift-ws-week-drop');
        if (drop && !drop.contains(e.relatedTarget)) drop.classList.remove('shift-ws-drop-target');
      });
      shiftSection?.addEventListener('drop', e => {
        const drop = e.target.closest('.shift-ws-drop, .shift-ws-week-drop');
        if (!drop) return;
        e.preventDefault();
        drop.classList.remove('shift-ws-drop-target');
        // Day mode: user card → shift group
        if (drop.classList.contains('shift-ws-drop') && sbDragKind === 'user' && sbDragUser) {
          const shiftId = drop.dataset.shiftId;
          const date = State.shiftWorkspace.date || getToday();
          this.applyShiftAssignment(sbDragUser, shiftId === 'off' ? null : shiftId, date);
        }
        // Week mode: chip → different cell (move/reassign)
        if (drop.classList.contains('shift-ws-week-drop') && sbDragKind === 'chip' && sbDragUser) {
          const newUser = drop.dataset.userId;
          const newDate = drop.dataset.date;
          if (newUser === sbDragUser && newDate === sbDragDate) return; // no-op
          // If target is a different user, that's a reassign to that user on that date.
          // Semantics: move means (1) remove the source assignment on sbDragDate, (2) assign sbDragShift to newUser on newDate.
          this.applyShiftMove(sbDragUser, sbDragDate, newUser, newDate, sbDragShift);
        }
        // Week mode: if a user-card is dropped onto a cell, open the
        // quick-assign popover for that cell so the user can choose a
        // shift. Prevents accidental mass-unassignment.
        if (drop.classList.contains('shift-ws-week-drop') && sbDragKind === 'user' && sbDragUser) {
          this.openShiftQuickAssign(drop, sbDragUser, drop.dataset.date);
        }
      });
      shiftSection?.addEventListener('dragend', () => {
        document.querySelectorAll('.shift-ws-drop-target').forEach(el => el.classList.remove('shift-ws-drop-target'));
        document.querySelectorAll('.shift-ws-user-card.dragging, .shift-ws-week-chip.dragging').forEach(el => el.classList.remove('dragging'));
        sbDragUser = sbDragDate = sbDragShift = sbDragKind = null;
      });

      // Persist stable workspace prefs (mode, week start) into settings.
      this._persistShiftWorkspace = () => {
        const ws = State.shiftWorkspace;
        Store.settings.shiftWorkspace = {
          mode: ws.mode,
          date: ws.date,
          weekStart: ws.weekStart
        };
        Store.saveDebounced('settings');
      };

      // ----- Shift Workspace quick-assign popover ------------------
      const shiftPopover = document.getElementById('shiftWsPopover');
      shiftPopover?.addEventListener('click', e => {
        const userId = shiftPopover.getAttribute('data-user-id');
        const date = shiftPopover.getAttribute('data-date');
        if (!userId || !date) return;

        const applyWeek = e.target.closest('[data-apply-week]');
        if (applyWeek) {
          // Apply currently-assigned shift on that date to the rest of the week.
          const cur = Store.getUserShift(userId, date);
          if (!cur) { UI.showToast('Assign a shift first, then apply to week'); return; }
          const weekStart = UI.getMondayIso(new Date(date + 'T00:00:00'));
          const days = UI.getDateRange(weekStart, 7);
          const undoOps = [];
          for (const d of days) {
            const existing = Store.shiftAssignments.find(sa =>
              sa.userId === userId && sa.startDate <= d && (!sa.endDate || sa.endDate >= d)
            );
            undoOps.push({ date: d, prevShiftId: existing ? existing.shiftId : null });
            Store.assignShift(userId, cur.id, d);
          }
          UI.showToast(`Applied ${cur.name} to 7 days`, {
            label: 'Undo',
            onClick: () => {
              for (const op of undoOps) {
                const currAsg = Store.shiftAssignments.find(sa =>
                  sa.userId === userId && sa.startDate <= op.date && (!sa.endDate || sa.endDate >= op.date)
                );
                if (currAsg) Store.removeShiftAssignment(currAsg.id);
                if (op.prevShiftId) Store.assignShift(userId, op.prevShiftId, op.date);
              }
              UI.renderShiftBoard();
            }
          });
          Logic.closeShiftQuickAssign();
          UI.renderShiftBoard();
          return;
        }
        const item = e.target.closest('.shift-ws-popover-item');
        if (item) {
          const shiftId = item.dataset.shiftId || null;
          Logic.applyShiftAssignment(userId, shiftId, date);
          Logic.closeShiftQuickAssign();
        }
      });
      document.addEventListener('click', e => {
        const pop = document.getElementById('shiftWsPopover');
        if (!pop || !pop.classList.contains('open')) return;
        if (pop.contains(e.target)) return;
        if (e.target.closest('.shift-ws-week-drop')) return; // opening popover itself
        Logic.closeShiftQuickAssign();
      });

      // ----- Shift pattern modal wiring ----------------------------
      const patternOverlay = document.getElementById('shiftPatternModalOverlay');
      document.getElementById('closeShiftPatternBtn')?.addEventListener('click', () => Logic.closeShiftPatternModal());
      document.getElementById('cancelShiftPatternBtn')?.addEventListener('click', () => Logic.closeShiftPatternModal());
      document.getElementById('saveShiftPatternBtn')?.addEventListener('click', () => Logic.saveShiftPattern());
      patternOverlay?.addEventListener('click', e => {
        if (e.target === patternOverlay) Logic.closeShiftPatternModal();
        const del = e.target.closest('.shift-pattern-delete');
        if (del?.dataset.patternId) Logic.deleteShiftPattern(del.dataset.patternId);
        const preset = e.target.closest('[data-preset]');
        if (preset) {
          const map = {
            weekdays: [1,2,3,4,5],
            weekend:  [0,6],
            mwf:      [1,3,5],
            tth:      [2,4],
            all:      [0,1,2,3,4,5,6],
            none:     []
          };
          const wanted = new Set(map[preset.dataset.preset] || []);
          document.querySelectorAll('.shift-pattern-day-check').forEach(cb => {
            cb.checked = wanted.has(parseInt(cb.value, 10));
          });
        }
      });

      // ============================================================
      //              CALLBACKS VIEW EVENT HANDLERS
      // ------------------------------------------------------------
      // Single delegated handler on #viewCallbacks so re-renders never
      // lose listeners. Covers mode tabs, filters, card actions, and
      // the alert banner. Modals are wired at the bottom of init.
      // ============================================================
      const callbackSection = document.getElementById('viewCallbacks');

      callbackSection?.addEventListener('click', e => {
        const tab = e.target.closest('.callback-mode-tab');
        if (tab?.dataset.scope) {
          State.callbacksView.scope = tab.dataset.scope;
          State.callbacksView.assigneeFilter = '';
          UI.renderCallbacksView();
          return;
        }
        if (e.target.id === 'callbackAddBtn' || e.target.closest('#callbackAddBtn')) {
          Logic.openCallbackModal(); return;
        }
        if (e.target.id === 'backFromCallbacksBtn') {
          this.navigateTo('team'); return;
        }
        if (e.target.id === 'callbackAlertShowOverdueBtn') {
          State.callbacksView.status = 'overdue';
          UI.renderCallbacksView();
          return;
        }

        // Active filter chips.
        const chip = e.target.closest('.callback-chip');
        if (chip?.dataset.clear) {
          Logic.clearCallbackFilter(chip.dataset.clear);
          return;
        }

        // Bucket header toggle.
        const toggle = e.target.closest('.callback-group-toggle');
        if (toggle) {
          const group = toggle.closest('.callback-group');
          const collapsed = group.dataset.collapsed === '1';
          group.dataset.collapsed = collapsed ? '0' : '1';
          toggle.textContent = collapsed ? 'Hide' : 'Show';
          return;
        }

        // Card action buttons.
        const action = e.target.closest('.callback-action');
        if (action?.dataset.action && action.dataset.id) {
          Logic.handleCallbackAction(action.dataset.action, action.dataset.id);
          return;
        }
      });

      // Debounced search.
      let callbackSearchTimer = null;
      document.getElementById('callbackSearch')?.addEventListener('input', e => {
        clearTimeout(callbackSearchTimer);
        const v = e.target.value;
        callbackSearchTimer = setTimeout(() => {
          State.callbacksView.search = v;
          UI.renderCallbacksView();
        }, 180);
      });

      callbackSection?.addEventListener('change', e => {
        if (e.target.id === 'callbackStatusFilter') {
          State.callbacksView.status = e.target.value;
          UI.renderCallbacksView();
        } else if (e.target.id === 'callbackAssigneeFilter') {
          State.callbacksView.assigneeFilter = e.target.value;
          UI.renderCallbacksView();
        } else if (e.target.id === 'callbackShiftFilter') {
          State.callbacksView.shiftFilter = e.target.value;
          UI.renderCallbacksView();
        } else if (e.target.id === 'callbackDateFilter') {
          State.callbacksView.dateFilter = e.target.value;
          UI.renderCallbacksView();
        }
      });

      // Callback modal wiring.
      document.getElementById('closeCallbackModalBtn')?.addEventListener('click', () => Logic.closeCallbackModal());
      document.getElementById('cancelCallbackBtn')?.addEventListener('click', () => Logic.closeCallbackModal());
      document.getElementById('saveCallbackBtn')?.addEventListener('click', () => Logic.saveCallbackFromModal());
      document.getElementById('callbackModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'callbackModalOverlay') Logic.closeCallbackModal();
      });

      // Complete modal.
      document.getElementById('closeCallbackCompleteBtn')?.addEventListener('click', () => Logic.closeCallbackCompleteModal());
      document.getElementById('cancelCallbackCompleteBtn')?.addEventListener('click', () => Logic.closeCallbackCompleteModal());
      document.getElementById('confirmCallbackCompleteBtn')?.addEventListener('click', () => Logic.confirmCallbackComplete());
      document.getElementById('callbackCompleteOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'callbackCompleteOverlay') Logic.closeCallbackCompleteModal();
      });

      // Reschedule modal.
      document.getElementById('closeCallbackRescheduleBtn')?.addEventListener('click', () => Logic.closeCallbackRescheduleModal());
      document.getElementById('cancelCallbackRescheduleBtn')?.addEventListener('click', () => Logic.closeCallbackRescheduleModal());
      document.getElementById('confirmCallbackRescheduleBtn')?.addEventListener('click', () => Logic.confirmCallbackReschedule());
      document.getElementById('callbackRescheduleOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'callbackRescheduleOverlay') Logic.closeCallbackRescheduleModal();
      });

      // Re-check overdue every 60s so the badge/banner tick up naturally.
      setInterval(() => {
        if (State.currentView === 'callbacks') UI.renderCallbacksView();
        UI.renderCallbackSidebarBadge?.();
      }, 60000);

      // Legacy drag-and-drop for shift-team-card (inside #shiftManagementOverlay modal)
      let draggedUser = null;
      document.addEventListener('dragstart', e => {
        if (e.target.classList?.contains('shift-team-card')) {
          draggedUser = e.target.dataset.userId;
          e.target.classList.add('dragging');
        }
      });
      document.addEventListener('dragend', e => {
        if (e.target.classList?.contains('shift-team-card')) e.target.classList.remove('dragging');
        draggedUser = null;
      });

      // ===== Task drag-and-drop (board + schedule views) =====
      let draggedTaskId = null;

      document.addEventListener('dragstart', e => {
        const card = e.target.closest('.board-card, .schedule-item');
        if (!card || !card.dataset.id) return;
        draggedTaskId = parseInt(card.dataset.id, 10);
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', String(draggedTaskId)); } catch (_) {}
        }
      });

      document.addEventListener('dragover', e => {
        if (draggedTaskId == null) return;
        const col = e.target.closest('.board-column, .board-backlog-grid, .time-slot-drop');
        if (col) {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          col.classList.add('task-drop-target');
        }
      });

      document.addEventListener('dragleave', e => {
        const col = e.target.closest('.board-column, .board-backlog-grid, .time-slot-drop');
        if (col && !col.contains(e.relatedTarget)) col.classList.remove('task-drop-target');
      });

      document.addEventListener('drop', e => {
        if (draggedTaskId == null) return;
        const col = e.target.closest('.board-column, .board-backlog-grid, .time-slot-drop');
        if (!col) return;
        e.preventDefault();
        col.classList.remove('task-drop-target');

        const item = Store.items.find(i => i.id === draggedTaskId);
        if (!item) return;
        const currentUser = Store.getCurrentUser();

        // Board column or backlog: change date (empty = unscheduled)
        if (col.classList.contains('board-column') || col.classList.contains('board-backlog-grid')) {
          const newDate = col.dataset.date || null;
          const oldDate = item.date || null;
          if (newDate !== oldDate) {
            item.date = newDate;
            item.updatedAt = Date.now();
            Store.addActivity(item.id, currentUser.id, 'rescheduled',
              newDate ? `Rescheduled to ${newDate}` : 'Moved to backlog');
            Store.saveDebounced('items', 'activities');
            UI.showToast(newDate ? `Moved to ${newDate}` : 'Moved to backlog');
            Logic.routeView();
          }
        }

        // Schedule view time slot: change time (and optionally date to today)
        if (col.classList.contains('time-slot-drop')) {
          const hour = col.dataset.hour;
          if (hour != null) {
            const newTime = String(hour).padStart(2, '0') + ':00';
            const oldTime = item.time || null;
            if (newTime !== oldTime) {
              item.time = newTime;
              item.updatedAt = Date.now();
              Store.addActivity(item.id, currentUser.id, 'rescheduled', `Time changed to ${newTime}`);
              Store.saveDebounced('items', 'activities');
              UI.showToast(`Time set to ${newTime}`);
              Logic.routeView();
            }
          }
        }
      });

      document.addEventListener('dragend', e => {
        const card = e.target.closest('.board-card, .schedule-item');
        if (card) card.classList.remove('dragging');
        document.querySelectorAll('.task-drop-target').forEach(el => el.classList.remove('task-drop-target'));
        draggedTaskId = null;
      });

      // Shift dropdown change handler
      document.addEventListener('change', e => {
        if (e.target.classList.contains('shift-select-dropdown')) {
          const userId = e.target.dataset.userId;
          const shiftId = e.target.value;
          const currentDate = e.target.dataset.currentDate || getToday();
          
          if (shiftId) {
            Store.assignShift(userId, shiftId, currentDate);
            UI.showToast('Shift assigned');
          } else {
            // Remove shift
            const assignment = Store.shiftAssignments.find(sa => 
              sa.userId === userId && 
              sa.startDate <= currentDate && 
              (!sa.endDate || sa.endDate >= currentDate)
            );
            if (assignment) {
              Store.removeShiftAssignment(assignment.id);
              UI.showToast('Shift removed');
            }
          }
          
          UI.renderShiftBoard(currentDate);
          UI.renderCurrentShiftInfo();
        }
      });

      // ADVANCED SEARCH & FILTERS

      // Open advanced search modal
      document.getElementById('advancedSearchBtn')?.addEventListener('click', () => {
        UI.renderAdvancedSearchSelects();
        document.getElementById('advancedSearchModalOverlay')?.classList.add('visible');
      });

      document.getElementById('closeAdvancedSearchBtn')?.addEventListener('click', () => {
        document.getElementById('advancedSearchModalOverlay')?.classList.remove('visible');
      });

      document.getElementById('advancedSearchModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'advancedSearchModalOverlay') {
          document.getElementById('advancedSearchModalOverlay')?.classList.remove('visible');
        }
      });

      document.getElementById('cancelAdvSearchBtn')?.addEventListener('click', () => {
        document.getElementById('advancedSearchModalOverlay')?.classList.remove('visible');
      });

      // Execute advanced search
      document.getElementById('executeAdvSearchBtn')?.addEventListener('click', () => {
        const criteria = {
          text: document.getElementById('advSearchText')?.value,
          assigneeId: document.getElementById('advSearchAssignee')?.value || null,
          creatorId: document.getElementById('advSearchCreator')?.value || null,
          priority: document.getElementById('advSearchPriority')?.value || null,
          status: document.getElementById('advSearchStatus')?.value || null,
          projectId: document.getElementById('advSearchProject')?.value || null,
          dateFrom: document.getElementById('advSearchDateFrom')?.value || null,
          dateTo: document.getElementById('advSearchDateTo')?.value || null,
          done: document.getElementById('advSearchIncludeDone')?.checked ? undefined : false
        };

        State.advancedSearchCriteria = criteria;
        document.getElementById('advancedSearchModalOverlay')?.classList.remove('visible');
        Logic.route();
      });

      // Save filter
      document.getElementById('saveFilterBtn')?.addEventListener('click', () => {
        const name = prompt('Filter name:', 'My Filter');
        if (name) {
          const criteria = {
            text: document.getElementById('advSearchText')?.value,
            assigneeId: document.getElementById('advSearchAssignee')?.value || null,
            creatorId: document.getElementById('advSearchCreator')?.value || null,
            priority: document.getElementById('advSearchPriority')?.value || null,
            status: document.getElementById('advSearchStatus')?.value || null,
            projectId: document.getElementById('advSearchProject')?.value || null,
            dateFrom: document.getElementById('advSearchDateFrom')?.value || null,
            dateTo: document.getElementById('advSearchDateTo')?.value || null
          };
          Store.saveFilter(name, criteria);
          UI.showToast(`Filter "${name}" saved`);
        }
      });

      // ========== ESCALATIONS & APPROVALS EVENT HANDLERS ==========

      // Escalation filter bar
      document.getElementById('escalationFilterBar')?.addEventListener('click', e => {
        const btn = e.target.closest('.filter-btn');
        if (btn) {
          State.escalationFilter = btn.dataset.filter;
          UI.renderEscalationsView();
        }
      });

      // Back from escalations
      document.getElementById('backFromEscalationsBtn')?.addEventListener('click', () => {
        this.navigateTo('tasks', 'all');
      });

      // Back from priority queue
      document.getElementById('backFromPriorityQueueBtn')?.addEventListener('click', () => {
        this.navigateTo('tasks', 'all');
      });

      // Escalate new task button
      const escalateBtn = document.getElementById('escalateNewTaskBtn');
      escalateBtn?.addEventListener('click', () => {
        UI.renderEscalateModal();
        const overlay = document.getElementById('escalateModalOverlay');
        if (overlay) {
          overlay.classList.add('visible');
          overlay.setAttribute('aria-hidden', 'false');
        }
      });

      // Escalate modal handlers
      document.getElementById('closeEscalateModalBtn')?.addEventListener('click', () => {
        const overlay = document.getElementById('escalateModalOverlay');
        if (overlay) {
          overlay.classList.remove('visible');
          overlay.setAttribute('aria-hidden', 'true');
        }
      });

      document.getElementById('cancelEscalateBtn')?.addEventListener('click', () => {
        const overlay = document.getElementById('escalateModalOverlay');
        if (overlay) {
          overlay.classList.remove('visible');
          overlay.setAttribute('aria-hidden', 'true');
        }
      });

      document.getElementById('escalateModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'escalateModalOverlay') {
          const overlay = document.getElementById('escalateModalOverlay');
          if (overlay) {
            overlay.classList.remove('visible');
            overlay.setAttribute('aria-hidden', 'true');
          }
        }
      });

      // Task preview when selecting task to escalate
      document.getElementById('escalateTaskSelect')?.addEventListener('change', e => {
        const taskId = e.target.value;
        const preview = document.getElementById('escalateTaskPreview');
        if (!taskId || !preview) {
          if (preview) preview.style.display = 'none';
          return;
        }
        
        const task = Store.items.find(i => i.id === parseInt(taskId, 10));
        if (task) {
          const project = task.pid ? Store.getProject(task.pid) : null;
          const assignee = Store.getUser(task.assigneeId);
          preview.innerHTML = `
            <h4>${escapeHtml(task.text)}</h4>
            <div class="meta">
              ${project ? `<span>${project.icon} ${escapeHtml(project.name)}</span>` : ''}
              ${assignee ? `<span>👤 ${escapeHtml(assignee.name)}</span>` : ''}
              ${task.date ? `<span>📅 ${task.date}</span>` : ''}
              <span class="task-badge badge-${task.priority}">${task.priority}</span>
            </div>
          `;
          preview.style.display = 'block';
        }
      });

      // Submit escalation
      document.getElementById('submitEscalateBtn')?.addEventListener('click', () => {
        const taskId = document.getElementById('escalateTaskSelect').value;
        const toUserId = document.getElementById('escalateToSelect').value;
        const priority = document.getElementById('escalatePriority').value;
        const reason = document.getElementById('escalateReason').value.trim();
        const action = document.getElementById('escalateAction').value;

        if (!taskId) return UI.showToast('Please select a task');
        if (!toUserId) return UI.showToast('Please select a reviewer');

        Store.createEscalation(taskId, toUserId, priority, reason, action);
        document.getElementById('escalateModalOverlay').classList.remove('visible');

        // The sender doesn't appear in their own "Pending Approval"
        // inbox (that's the reviewer's queue); their escalation lives in
        // "Sent for Review". Auto-navigate there so they immediately see
        // the thing they just submitted instead of an empty Pending list.
        const reviewer = Store.getUser(toUserId);
        UI.showToast(`Sent to ${reviewer?.name || 'reviewer'} for approval`);
        this.navigateTo('escalations', 'sent');
      });

      // Shift presence status (working / break / lunch).
      document.addEventListener('click', e => {
        const btn = e.target.closest('[data-action="set-availability-status"]');
        if (!btn) return;
        const status = btn.dataset.status || 'available';
        const currentUser = Store.getCurrentUser();
        if (!currentUser) return;
        Store.setAvailabilityStatus(currentUser.id, status);
        UI.renderCurrentShiftInfo();
        if (State.currentView === 'dashboard') UI.renderManagerDashboard();
        const label = status === 'break' ? 'On break' : status === 'lunch' ? 'At lunch' : 'Working';
        UI.showToast(`Status updated: ${label}`);
      });

      // Approve/Reject escalation handlers
      document.addEventListener('click', e => {
        // Approve escalation
        if (e.target.closest('[data-action="approve-escalation"]')) {
          const btn = e.target.closest('[data-action="approve-escalation"]');
          const escalationId = btn.dataset.escalationId;
          const resolution = prompt('Add a comment (optional):');
          Store.resolveEscalation(escalationId, 'approved', resolution || 'Approved');
          UI.showToast('Escalation approved');
          this.route();
        }

        // Reject escalation
        if (e.target.closest('[data-action="reject-escalation"]')) {
          const btn = e.target.closest('[data-action="reject-escalation"]');
          const escalationId = btn.dataset.escalationId;
          const resolution = prompt('Reason for rejection:');
          if (resolution !== null) {
            Store.resolveEscalation(escalationId, 'rejected', resolution || 'Rejected');
            UI.showToast('Escalation rejected');
            this.route();
          }
        }

        // View task from escalation
        if (e.target.closest('[data-action="view-task"]')) {
          const btn = e.target.closest('[data-action="view-task"]');
          const itemId = btn.dataset.id;
          State.viewingTaskDetails = parseInt(itemId, 10);
          UI.renderTaskDetailPanel(itemId);
        }

        // Mark task as done from priority queue
        if (e.target.closest('[data-action="mark-done"]')) {
          const btn = e.target.closest('[data-action="mark-done"]');
          const itemId = parseInt(btn.dataset.id, 10);
          this.toggleTask(itemId);
        }
      });

      // ========== QUICK ACTIONS CONTEXT MENU ==========

      // Right-click on task row to show quick actions
      document.addEventListener('contextmenu', e => {
        const taskRow = e.target.closest('.task-row');
        if (taskRow && taskRow.dataset.id) {
          e.preventDefault();
          UI.showQuickActionsMenu(parseInt(taskRow.dataset.id, 10), e.clientX, e.clientY);
        }
      });

      // Close quick actions menu on click outside
      document.addEventListener('click', e => {
        if (!e.target.closest('.quick-actions-menu') && !e.target.closest('.quick-submenu')) {
          UI.hideQuickActionsMenu();
        }
      });

      // Quick action item clicks
      document.getElementById('quickActionsMenu')?.addEventListener('click', e => {
        const item = e.target.closest('.quick-action-item');
        if (!item || !State.quickActionsTarget) return;

        const action = item.dataset.action;
        const taskId = State.quickActionsTarget;
        const task = Store.items.find(i => i.id === taskId);
        if (!task) return;

        switch (action) {
          case 'mark-progress':
            task.status = 'in-progress';
            task.done = false;
            Store.addActivity(task.id, Store.getCurrentUser().id, 'status_changed', 'Status changed to In Progress');
            Store.save();
            UI.hideQuickActionsMenu();
            UI.showToast('Status updated');
            this.route();
            break;

          case 'mark-review':
            task.status = 'in-review';
            task.done = false;
            Store.addActivity(task.id, Store.getCurrentUser().id, 'status_changed', 'Status changed to In Review');
            Store.save();
            UI.hideQuickActionsMenu();
            UI.showToast('Submitted for review');
            this.route();
            break;

          case 'mark-done':
            task.status = 'done';
            task.done = true;
            Store.addActivity(task.id, Store.getCurrentUser().id, 'completed', 'Task marked as done');
            Store.save();
            UI.hideQuickActionsMenu();
            UI.showToast('Task completed');
            this.route();
            break;

          case 'escalate':
            UI.hideQuickActionsMenu();
            document.getElementById('escalateTaskSelect').value = taskId;
            document.getElementById('escalateTaskSelect').dispatchEvent(new Event('change'));
            UI.renderEscalateModal();
            document.getElementById('escalateModalOverlay').classList.add('visible');
            break;

          case 'reassign':
            const rect = item.getBoundingClientRect();
            UI.showQuickSubmenu('quickReassignMenu', rect.right + 5, rect.top);
            break;

          case 'change-priority':
            const prioRect = item.getBoundingClientRect();
            UI.showQuickSubmenu('quickPriorityMenu', prioRect.right + 5, prioRect.top);
            break;

          case 'move-project':
            const projRect = item.getBoundingClientRect();
            UI.showQuickSubmenu('quickProjectMenu', projRect.right + 5, projRect.top);
            break;

          case 'add-dependency':
            UI.hideQuickActionsMenu();
            State.viewingTaskDetails = taskId;
            UI.renderTaskDetailPanel(taskId);
            setTimeout(() => {
              const depTab = document.querySelector('[data-tab="dependencies"]');
              if (depTab) {
                depTab.click();
              }
            }, 100);
            break;

          case 'add-comment':
            UI.hideQuickActionsMenu();
            State.viewingTaskDetails = taskId;
            UI.renderTaskDetailPanel(taskId);
            break;

          case 'duplicate':
            const newTask = { ...task, id: Date.now(), createdAt: Date.now(), done: false, status: 'todo' };
            Store.items.push(newTask);
            Store.addActivity(newTask.id, Store.getCurrentUser().id, 'created', 'Duplicated from another task');
            Store.save();
            UI.hideQuickActionsMenu();
            UI.showToast('Task duplicated');
            this.route();
            break;

          case 'delete':
            UI.hideQuickActionsMenu();
            this.deleteTask(taskId);
            break;
        }
      });

      // Quick submenu item clicks
      document.addEventListener('click', e => {
        // Reassign from submenu
        if (e.target.closest('#quickReassignList .quick-submenu-item')) {
          const item = e.target.closest('.quick-submenu-item');
          const userId = item.dataset.userId;
          const task = Store.items.find(i => i.id === State.quickActionsTarget);
          if (task && userId) {
            const oldAssignee = Store.getUser(task.assigneeId);
            const newAssignee = Store.getUser(userId);
            task.assigneeId = userId;
            task.updatedAt = Date.now();
            Store.addActivity(task.id, Store.getCurrentUser().id, 'reassigned', `Reassigned from ${oldAssignee?.name || 'unassigned'} to ${newAssignee?.name}`);
            Store.save();
            UI.hideQuickActionsMenu();
            UI.showToast(`Reassigned to ${newAssignee?.name}`);
            this.route();
          }
        }

        // Priority from submenu
        if (e.target.closest('#quickPriorityMenu .quick-submenu-item')) {
          const item = e.target.closest('.quick-submenu-item');
          const priority = item.dataset.priority;
          const task = Store.items.find(i => i.id === State.quickActionsTarget);
          if (task && priority) {
            const oldPriority = task.priority;
            task.priority = priority;
            task.updatedAt = Date.now();
            Store.addActivity(task.id, Store.getCurrentUser().id, 'priority_changed', `Priority changed from ${oldPriority} to ${priority}`);
            Store.save();
            UI.hideQuickActionsMenu();
            UI.showToast(`Priority set to ${priority}`);
            this.route();
          }
        }

        // Project from submenu
        if (e.target.closest('#quickProjectList .quick-submenu-item')) {
          const item = e.target.closest('.quick-submenu-item');
          const projectId = item.dataset.projectId || null;
          const task = Store.items.find(i => i.id === State.quickActionsTarget);
          if (task) {
            const oldProject = Store.getProject(task.pid);
            const newProject = projectId ? Store.getProject(projectId) : null;
            task.pid = projectId;
            task.updatedAt = Date.now();
            Store.addActivity(task.id, Store.getCurrentUser().id, 'moved', `Moved from ${oldProject?.name || 'No Project'} to ${newProject?.name || 'No Project'}`);
            Store.save();
            UI.hideQuickActionsMenu();
            UI.showToast(`Moved to ${newProject?.name || 'No Project'}`);
            this.route();
          }
        }
      });

      // Sidebar navigation for escalations and priority queue
      document.getElementById('sidebar')?.addEventListener('click', e => {
        const btn = e.target.closest('.sidebar-item');
        if (!btn) return;
        
        const view = btn.dataset.view;
        const filter = btn.dataset.filter;
        
        if (view === 'escalations') {
          State.escalationFilter = filter || 'pending';
          this.navigateTo('escalations');
        } else if (view === 'priorityQueue') {
          this.navigateTo('priorityQueue');
        }
      });

      // Calendar month navigation (prev/next/today). Uses event delegation
      // so it works for both global and project calendar containers.
      document.addEventListener('click', e => {
        const prev = e.target.closest('[data-action="calendar-prev"]');
        const next = e.target.closest('[data-action="calendar-next"]');
        const today = e.target.closest('[data-action="calendar-today"]');
        if (!prev && !next && !today) return;
        const todayStr = getToday();
        const [ty, tm] = todayStr.split('-').map(n => parseInt(n, 10));
        let cm = State.calendarMonth || { year: ty, month: tm };
        if (prev) {
          cm = { year: cm.month === 1 ? cm.year - 1 : cm.year, month: cm.month === 1 ? 12 : cm.month - 1 };
        } else if (next) {
          cm = { year: cm.month === 12 ? cm.year + 1 : cm.year, month: cm.month === 12 ? 1 : cm.month + 1 };
        } else if (today) {
          cm = null;
        }
        State.calendarMonth = cm;
        this.routeView();
      });

      // Global keyboard shortcuts (`/`, `n`, `?`, `g` sequences, plus Esc handled below)
      document.getElementById('shortcutsHelpBtn')?.addEventListener('click', () => {
        document.getElementById('shortcutsModalOverlay')?.classList.add('visible');
      });
      document.getElementById('closeShortcutsModalBtn')?.addEventListener('click', () => {
        document.getElementById('shortcutsModalOverlay')?.classList.remove('visible');
      });
      document.getElementById('shortcutsModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'shortcutsModalOverlay') {
          document.getElementById('shortcutsModalOverlay').classList.remove('visible');
        }
      });

      let gSeqPending = null; // For "g t", "g m" sequence shortcuts
      document.addEventListener('keydown', e => {
        // Ignore when the user is typing in a field
        const t = e.target;
        const isEditable = t && (
          t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable
        );
        // Allow Escape everywhere
        if (e.key === 'Escape') return;

        if (isEditable) return;
        // Ignore if modifier combos (reserved for browser/OS)
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        // Handle "g X" sequences first
        if (gSeqPending && (Date.now() - gSeqPending.time < 1200)) {
          if (e.key === 't') { e.preventDefault(); Logic.navigateTo('tasks', 'all'); gSeqPending = null; return; }
          if (e.key === 'm') { e.preventDefault(); Logic.navigateTo('tasks', 'my'); gSeqPending = null; return; }
          if (e.key === 'd') { e.preventDefault(); Logic.navigateTo('dashboard'); gSeqPending = null; return; }
          if (e.key === 'p') { e.preventDefault(); Logic.navigateTo('priorityQueue'); gSeqPending = null; return; }
          if (e.key === 'w') { e.preventDefault(); Logic.navigateTo('team'); gSeqPending = null; return; }
          if (e.key === 's') { e.preventDefault(); Logic.navigateTo('shifts'); gSeqPending = null; return; }
          if (e.key === 'c') { e.preventDefault(); Logic.navigateTo('callbacks'); gSeqPending = null; return; }
          gSeqPending = null;
        }

        if (e.key === '/') {
          e.preventDefault();
          document.getElementById('searchInput')?.focus();
        } else if (e.key === 'n') {
          e.preventDefault();
          // In the Callbacks view, "n" opens the New callback modal
          // instead of focusing the task input.
          if (State.currentView === 'callbacks') Logic.openCallbackModal();
          else document.getElementById('taskInput')?.focus();
        } else if (e.key === '?') {
          e.preventDefault();
          document.getElementById('shortcutsModalOverlay')?.classList.add('visible');
        } else if (e.key === 'g') {
          gSeqPending = { time: Date.now() };
        }
      });

      // Modal a11y: MutationObserver watches every `.modal-overlay` and, whenever
      // `.visible` is toggled, updates aria-hidden, traps focus, and restores focus on close.
      // This lets existing code keep using `classList.add('visible')` without refactors.
      const modalPreviousFocus = new WeakMap();
      const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

      const trapFocus = (overlay, e) => {
        if (e.key !== 'Tab') return;
        const focusables = overlay.querySelectorAll(focusableSelector);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      };

      const onModalOpen = (overlay) => {
        overlay.setAttribute('aria-hidden', 'false');
        modalPreviousFocus.set(overlay, document.activeElement);
        // Focus first focusable on next frame (after display change).
        requestAnimationFrame(() => {
          const first = overlay.querySelector(focusableSelector);
          if (first) first.focus();
        });
        // Per-modal Tab handler
        overlay._trapHandler = (ev) => trapFocus(overlay, ev);
        overlay.addEventListener('keydown', overlay._trapHandler);
      };

      const onModalClose = (overlay) => {
        overlay.setAttribute('aria-hidden', 'true');
        if (overlay._trapHandler) {
          overlay.removeEventListener('keydown', overlay._trapHandler);
          overlay._trapHandler = null;
        }
        const prev = modalPreviousFocus.get(overlay);
        if (prev && typeof prev.focus === 'function' && document.body.contains(prev)) {
          prev.focus();
        }
      };

      const initModalObserver = (overlay) => {
        // Sync initial state
        if (overlay.classList.contains('visible')) onModalOpen(overlay);
        else overlay.setAttribute('aria-hidden', 'true');
        const mo = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.attributeName !== 'class') continue;
            const isVisible = overlay.classList.contains('visible');
            const wasVisible = overlay.getAttribute('aria-hidden') === 'false';
            if (isVisible && !wasVisible) onModalOpen(overlay);
            else if (!isVisible && wasVisible) onModalClose(overlay);
          }
        });
        mo.observe(overlay, { attributes: true, attributeFilter: ['class'] });
      };

      document.querySelectorAll('.modal-overlay').forEach(initModalObserver);

      // Escape closes the topmost open modal
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        const openOverlays = Array.from(document.querySelectorAll('.modal-overlay.visible'));
        if (openOverlays.length === 0) return;
        const top = openOverlays[openOverlays.length - 1];
        top.classList.remove('visible');
        e.stopPropagation();
      });

      // Mobile sidebar hamburger toggle
      const sidebarEl = document.getElementById('sidebar');
      const scrimEl = document.getElementById('sidebarScrim');
      const toggleBtn = document.getElementById('sidebarToggleBtn');
      const setSidebarOpen = (open) => {
        if (!sidebarEl) return;
        sidebarEl.classList.toggle('open', open);
        scrimEl?.classList.toggle('visible', open);
        if (scrimEl) scrimEl.setAttribute('aria-hidden', open ? 'false' : 'true');
        toggleBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
        document.body.classList.toggle('sidebar-open', open);
      };
      toggleBtn?.addEventListener('click', () => {
        const open = !sidebarEl?.classList.contains('open');
        setSidebarOpen(open);
      });
      scrimEl?.addEventListener('click', () => setSidebarOpen(false));
      // Auto-close after a sidebar item is clicked (mobile only — CSS makes toggle invisible above 900px)
      sidebarEl?.addEventListener('click', e => {
        if (!e.target.closest('.sidebar-item')) return;
        if (window.matchMedia('(max-width: 900px)').matches) setSidebarOpen(false);
      });
      // Close sidebar on Escape when open
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && sidebarEl?.classList.contains('open')) {
          setSidebarOpen(false);
        }
      });

      // ============================================================
      //              REBALANCE MODAL CONTROLS
      // ============================================================
      document.getElementById('closeRebalanceModalBtn')?.addEventListener('click', () => this.closeRebalanceModal());
      document.getElementById('rebalanceCancelBtn')?.addEventListener('click', () => this.closeRebalanceModal());
      document.getElementById('rebalanceConfirmBtn')?.addEventListener('click', () => this.confirmRebalance());
      document.getElementById('rebalanceSelectAllBtn')?.addEventListener('click', () => {
        document.querySelectorAll('.rebalance-task-check').forEach(cb => cb.checked = true);
        this._updateRebalanceCount();
      });
      document.getElementById('rebalanceSelectOverdueBtn')?.addEventListener('click', () => {
        document.querySelectorAll('.rebalance-task-check').forEach(cb => {
          const row = cb.closest('.rebalance-task-row');
          cb.checked = row?.classList.contains('overdue') || false;
        });
        this._updateRebalanceCount();
      });
      document.getElementById('rebalanceTasks')?.addEventListener('change', e => {
        if (e.target.classList.contains('rebalance-task-check')) this._updateRebalanceCount();
      });
      document.getElementById('rebalanceModalOverlay')?.addEventListener('click', e => {
        if (e.target.id === 'rebalanceModalOverlay') this.closeRebalanceModal();
      });

      // Save-view modal controls
      document.getElementById('closeTeamSaveViewBtn')?.addEventListener('click', () => {
        document.getElementById('teamSaveViewModalOverlay')?.classList.remove('visible');
      });
      document.getElementById('teamSaveViewCancelBtn')?.addEventListener('click', () => {
        document.getElementById('teamSaveViewModalOverlay')?.classList.remove('visible');
      });
      document.getElementById('teamSaveViewConfirmBtn')?.addEventListener('click', () => {
        const name = document.getElementById('teamSaveViewName')?.value || '';
        this.saveCurrentTeamView(name);
      });
      document.getElementById('teamSaveViewName')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          this.saveCurrentTeamView(e.target.value);
        }
      });

      // ============================================================
      //         TEAM WORKSPACE KEYBOARD SHORTCUTS
      // ------------------------------------------------------------
      // Numbers 1-4 switch mode while the workspace is active. `r`
      // opens Rebalance for the last-focused member row or card.
      // ============================================================
      document.addEventListener('keydown', e => {
        if (State.currentView !== 'team') return;
        // Skip when typing in inputs.
        const tag = (e.target.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const modeMap = { '1': 'cards', '2': 'rows', '3': 'timeline', '4': 'matrix' };
        if (modeMap[e.key]) {
          e.preventDefault();
          State.teamWorkspace.mode = modeMap[e.key];
          this._persistTeamWorkspace?.();
          UI.renderTeamView();
          return;
        }
        if (e.key === 'r' || e.key === 'R') {
          const focused = document.activeElement?.closest('[data-user-id]');
          const uid = focused?.dataset.userId;
          if (uid) { e.preventDefault(); this.openRebalanceModal(uid); }
        }
      });

      // ============================================================
      //         SHIFT WORKSPACE KEYBOARD SHORTCUTS
      // ------------------------------------------------------------
      // 1/2/3 switch modes; arrow keys step day/week; `b` focuses
      // the bulk shift picker; `c` copies the current day forward.
      // ============================================================
      document.addEventListener('keydown', e => {
        if (State.currentView !== 'shifts') return;
        const tag = (e.target.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const modeMap = { '1': 'day', '2': 'week', '3': 'coverage' };
        if (modeMap[e.key]) {
          e.preventDefault();
          State.shiftWorkspace.mode = modeMap[e.key];
          State.shiftWorkspace.selectedUsers = [];
          this._persistShiftWorkspace?.();
          UI.renderShiftBoard();
          return;
        }
        if (e.key === 'ArrowLeft')  { e.preventDefault(); this.shiftPrevPeriod(); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); this.shiftNextPeriod(); return; }
        if (e.key === 't' || e.key === 'T') {
          e.preventDefault();
          State.shiftWorkspace.date = getToday();
          State.shiftWorkspace.weekStart = UI.getMondayIso(new Date());
          UI.renderShiftBoard();
          return;
        }
        if (e.key === 'b' || e.key === 'B') {
          e.preventDefault();
          document.getElementById('shiftWsBulkShift')?.focus();
          return;
        }
        if (e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          this.copyShiftsForward();
          return;
        }
      });
    }
  };

  window.CRMCore = {
    Store,
    State,
    UI,
    Logic,
    utils: { escapeHtml, hexToRgba, getToday, getWeekEnd, getInitials, getRoleColor, getRoleLabel, getRoleLevel, canDelegate, canManageProject }
  };
  if (window.CRMStoreAdapter?.attach) {
    window.CRMStore = window.CRMStoreAdapter.attach(Store);
  }
  window.Logic = Logic;
  Logic.init();
})();

