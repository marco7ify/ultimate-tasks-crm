(() => {
  'use strict';

  function createEventBus() {
    const listeners = new Map();

    return {
      on(eventName, cb) {
        if (!listeners.has(eventName)) listeners.set(eventName, new Set());
        listeners.get(eventName).add(cb);
        return () => this.off(eventName, cb);
      },
      off(eventName, cb) {
        if (!listeners.has(eventName)) return;
        listeners.get(eventName).delete(cb);
      },
      emit(eventName, payload) {
        if (!listeners.has(eventName)) return;
        for (const cb of listeners.get(eventName)) {
          try {
            cb(payload);
          } catch (err) {
            console.error(`Event handler failed for "${eventName}"`, err);
          }
        }
      }
    };
  }

  window.CRMEvents = { createEventBus, bus: createEventBus() };
})();
