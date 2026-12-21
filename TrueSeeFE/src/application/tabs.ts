import { createEmitter, type Emitter } from './syncEvents';

/** Lets several open copies of the app (browser tabs) work as one. */
export interface Tabs {
  /** Runs the task once no other tab runs one with the same name. */
  exclusive<T>(name: string, task: () => Promise<T>): Promise<T>;
  /** Events reach the listeners of every tab. They must be plain data. */
  emitter<T>(name: string): Emitter<T>;
}

/** The phone app: there is only ever one copy. */
export const singleTab: Tabs = {
  exclusive: (_name, task) => task(),
  emitter: () => createEmitter(),
};
