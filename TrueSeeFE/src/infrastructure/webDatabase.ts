export type WebStoreName =
  'messages' | 'queue' | 'posts' | 'postMedia' | 'state' | 'files';

function createStores(db: IDBDatabase): void {
  db.createObjectStore('messages', {
    keyPath: ['userId', 'clientMessageId'],
  }).createIndex('byConversation', ['userId', 'conversationId', 'createdAt']);

  // `seq` keeps the order of rows added in the same millisecond.
  const queue = db.createObjectStore('queue', {
    keyPath: 'seq',
    autoIncrement: true,
  });
  queue.createIndex('byId', 'id', { unique: true });
  queue.createIndex('byUser', ['userId', 'createdAt']);

  db.createObjectStore('posts', {
    keyPath: ['userId', 'clientPostId'],
  }).createIndex('byUser', ['userId', 'createdAt']);

  const media = db.createObjectStore('postMedia', {
    keyPath: 'seq',
    autoIncrement: true,
  });
  media.createIndex('byId', 'id', { unique: true });
  media.createIndex('byPost', ['userId', 'clientPostId']);

  db.createObjectStore('state', { keyPath: ['userId', 'key'] });
  db.createObjectStore('files', { keyPath: 'uri' });
}

export interface WebDatabase {
  /**
   * Runs `work` in one transaction and resolves once it is saved, with the
   * result of the request that `work` returns.
   */
  run<T = void>(
    stores: WebStoreName | WebStoreName[],
    mode: 'readonly' | 'readwrite',
    work: (transaction: IDBTransaction) => IDBRequest<T> | void,
  ): Promise<T>;
}

/** The browser's counterpart of the app's SQLite file. */
export function createWebDatabase(
  name = 'truesee',
  factory: () => IDBFactory = () => indexedDB,
): WebDatabase {
  let opened: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory().open(name, 1);
      request.onupgradeneeded = () => createStores(request.result);
      request.onsuccess = () => {
        const db = request.result;
        const forget = () => {
          opened = null;
        };
        db.onclose = forget;
        // A newer version of the app in another tab needs the old one closed.
        db.onversionchange = () => {
          db.close();
          forget();
        };
        resolve(db);
      };
      request.onerror = () => {
        opened = null;
        reject(request.error ?? new Error('Local storage is not available.'));
      };
    });
    return opened;
  }

  return {
    async run<T>(
      stores: WebStoreName | WebStoreName[],
      mode: 'readonly' | 'readwrite',
      work: (transaction: IDBTransaction) => IDBRequest<T> | void,
    ): Promise<T> {
      const db = await open();
      return new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(stores, mode);
        const request = work(transaction);
        transaction.oncomplete = () =>
          resolve((request ? request.result : undefined) as T);
        transaction.onabort = () =>
          reject(transaction.error ?? new Error('Could not save locally.'));
      });
    },
  };
}
