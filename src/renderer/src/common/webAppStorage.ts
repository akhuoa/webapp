import { formatError } from './common';

// A simple key-value storage for OpenCOR's Web app, which is based on IndexedDB rather than on localStorage since,
// unlike localStorage, IndexedDB can store values such as file handles.
// Note #1: the Web browser may not support IndexedDB or may not let us use it (e.g., in some private browsing modes),
//          in which case nothing gets stored, i.e. we behave as if there was nothing stored.
// Note #2: all the instances of OpenCOR's Web app that are running in the same Web browser (e.g., in different tabs)
//          share the same storage, so a value is never overwritten but updated (see update()), and all the instances
//          get to know about it (see onChange()), so that they can all reflect the same value.

const DATABASE_NAME = 'OpenCOR';
const DATABASE_VERSION = 1;
const STORE_NAME = 'keyValue';
const CHANNEL_NAME = 'OpenCOR';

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

// Load the value of the given key, or return null if there is no such value or if something went wrong.

export const load = async (key: string): Promise<unknown> => {
  const db = await openDatabase();

  if (!db) {
    return null;
  }

  return new Promise<unknown>((resolve) => {
    try {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);

      request.onsuccess = () => {
        resolve(request.result ?? null);
      };
      request.onerror = () => {
        console.warn(`OpenCOR: failed to load ${key}:`, formatError(request.error));

        resolve(null);
      };
    } catch (error: unknown) {
      console.warn(`OpenCOR: failed to load ${key}:`, formatError(error));

      resolve(null);
    }
  });
};

// Update the value of the given key using the given updater, and let all the instances of OpenCOR's Web app know about
// it (see onChange()). Return the new value, or null if something went wrong.
// Note: the value is retrieved and stored within the same read-write transaction, and IndexedDB runs read-write
//       transactions that use the same store one after the other, so an update cannot be lost because of another
//       instance updating the same value at the same time.

export const update = async <T>(key: string, updater: (oldValue: unknown) => T): Promise<T | null> => {
  const db = await openDatabase();

  if (!db) {
    return null;
  }

  const newValue = await new Promise<T | null>((resolve) => {
    try {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      let value: T | null = null;

      request.onsuccess = () => {
        try {
          value = updater(request.result ?? null);

          store.put(value, key);
        } catch (error: unknown) {
          console.warn(`OpenCOR: failed to update ${key}:`, formatError(error));

          transaction.abort();
        }
      };
      transaction.oncomplete = () => {
        resolve(value);
      };
      transaction.onabort = () => {
        if (transaction.error) {
          console.warn(`OpenCOR: failed to update ${key}:`, formatError(transaction.error));
        }

        resolve(null);
      };
    } catch (error: unknown) {
      console.warn(`OpenCOR: failed to update ${key}:`, formatError(error));

      resolve(null);
    }
  });

  if (newValue !== null && typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(CHANNEL_NAME);

    channel.postMessage(key);
    channel.close();
  }

  return newValue;
};

// Call the given callback whenever the value of the given key gets updated by an instance of OpenCOR's Web app,
// including the current one, and return a function to stop doing so.
// Note: a broadcast channel doesn't receive its own messages, but each call to onChange() uses its own broadcast
//       channel, so an instance also gets to know about its own updates (and about those of other instances in the
//       same page).

export const onChange = (key: string, callback: () => void): (() => void) | undefined => {
  if (typeof BroadcastChannel === 'undefined') {
    return undefined;
  }

  const channel = new BroadcastChannel(CHANNEL_NAME);

  channel.onmessage = (event: MessageEvent) => {
    if (event.data === key) {
      callback();
    }
  };

  return () => {
    channel.close();
  };
};
