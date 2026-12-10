import { formatError } from './common';

// A simple key-value storage for OpenCOR's Web app, which is based on IndexedDB rather than on localStorage since,
// unlike localStorage, IndexedDB can store values such as file handles.
// Note #1: the Web browser may not support IndexedDB or may not let us use it (e.g., in some private browsing modes),
//          in which case nothing gets stored, i.e. we behave as if there was nothing stored.
// Note #2: all the instances of OpenCOR's Web app that are running in the same Web browser (e.g., in different tabs)
//          share the same storage, so the last one to store a value wins.

const DATABASE_NAME = 'OpenCOR';
const DATABASE_VERSION = 1;
const STORE_NAME = 'keyValue';

let database: Promise<IDBDatabase | null> | null = null;

const openDatabase = (): Promise<IDBDatabase | null> => {
  if (database) {
    return database;
  }

  database = new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);

      return;
    }

    let request: IDBOpenDBRequest;

    try {
      request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    } catch (error: unknown) {
      console.warn('OpenCOR: failed to open our IndexedDB database:', formatError(error));

      resolve(null);

      return;
    }

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      console.warn('OpenCOR: failed to open our IndexedDB database:', formatError(request.error));

      resolve(null);
    };
    request.onblocked = () => {
      console.warn('OpenCOR: failed to open our IndexedDB database since it is blocked by another instance.');

      resolve(null);
    };
  });

  return database;
};

// Run the given request against our store and return its result, or null if something went wrong.

const runRequest = async <T>(
  mode: IDBTransactionMode,
  description: string,
  createRequest: (store: IDBObjectStore) => IDBRequest
): Promise<T | null> => {
  const db = await openDatabase();

  if (!db) {
    return null;
  }

  return new Promise<T | null>((resolve) => {
    try {
      const request = createRequest(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));

      request.onsuccess = () => {
        resolve((request.result as T | undefined) ?? null);
      };
      request.onerror = () => {
        console.warn(`OpenCOR: failed to ${description}:`, formatError(request.error));

        resolve(null);
      };
    } catch (error: unknown) {
      console.warn(`OpenCOR: failed to ${description}:`, formatError(error));

      resolve(null);
    }
  });
};

export const load = <T>(key: string): Promise<T | null> => {
  return runRequest<T>('readonly', `load ${key}`, (store) => store.get(key));
};

export const save = async (key: string, value: unknown): Promise<void> => {
  await runRequest<IDBValidKey>('readwrite', `save ${key}`, (store) => store.put(value, key));
};
