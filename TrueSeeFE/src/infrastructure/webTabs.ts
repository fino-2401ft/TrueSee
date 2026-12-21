import { createEmitter, type Emitter } from '../application/syncEvents';
import type { Tabs } from '../application/tabs';

/** Tabs of one browser share IndexedDB, so they also share its queue. */
export function createWebTabs(): Tabs {
  return {
    exclusive: (name, task) => navigator.locks.request(`truesee.${name}`, task),
    emitter<T>(name: string): Emitter<T> {
      const here = createEmitter<T>();
      const channel = new BroadcastChannel(`truesee.${name}`);
      channel.onmessage = (event: MessageEvent<T>) => here.emit(event.data);
      return {
        emit(event: T) {
          here.emit(event);
          channel.postMessage(event);
        },
        subscribe: here.subscribe,
      };
    },
  };
}
