import { formatError, isObject } from './common';
import * as webAppStorage from './webAppStorage';

// The session of OpenCOR's Web app, i.e. the files that are open and the file that is selected, so that they can be
// reopened and reselected at startup, like in OpenCOR (see MainWindow.ts).
// Note #1: unlike OpenCOR, which can only have one instance, OpenCOR's Web app can have several instances (e.g., in
//          different tabs), so each instance has its own session, which is identified by an id that is kept in the
//          session storage of the tab, so that it survives the tab being reloaded (but not a new tab being opened).
// Note #2: an instance holds a Web lock for its session for as long as it is running (the Web browser releases it when
//          the tab is closed or reloaded), so we can tell the session of a running instance from that of an instance
//          that is not running anymore.
// Note #3: when started, an instance reuses its own session, if any (i.e. if the tab got reloaded) and if it is not
//          being used by another instance (e.g., if the tab got duplicated, in which case its session storage got
//          duplicated too). Otherwise, if no other instance is running (i.e. OpenCOR's Web app is being started
//          afresh), it reuses the most recently updated session that is not used, if any. Otherwise, it starts a new
//          session, i.e. a new tab opened while OpenCOR's Web app is running starts without any file, like when trying
//          to start a second instance of OpenCOR.
// Note #4: only a file that is a remote file (i.e. a URL) or a local file with a file handle can be part of a session
//          (see the recent files in OpenCOR.vue).
// Note #5: we only keep the MAX_SESSIONS most recently updated sessions, so that sessions don't accumulate.
// Note #6: sessions require the Web Locks API, so they are not supported by Web browsers that don't support it.

const SESSIONS_STORAGE_KEY = 'sessions';
const SESSION_ID_KEY = 'OpenCOR.sessionId';
const SESSION_LOCK_PREFIX = 'OpenCOR.session.';
const OWN_SESSION_LOCK_TIMEOUT = 1000;
const MAX_SESSIONS = 10;

export interface WebAppSessionFile {
  filePath: string;
  source: string | FileSystemFileHandle;
}

export interface WebAppSession {
  files: WebAppSessionFile[];
  selectedFilePath: string;
  updatedAt: number;
}

type WebAppSessions = Record<string, WebAppSession>;

const isWebAppSessionFile = (value: unknown): value is WebAppSessionFile => {
  return (
    isObject(value) &&
    typeof value.filePath === 'string' &&
    (typeof value.source === 'string' ||
      (typeof FileSystemFileHandle !== 'undefined' && value.source instanceof FileSystemFileHandle))
  );
};

const isWebAppSession = (value: unknown): value is WebAppSession => {
  return (
    isObject(value) &&
    Array.isArray(value.files) &&
    value.files.every(isWebAppSessionFile) &&
    typeof value.selectedFilePath === 'string' &&
    typeof value.updatedAt === 'number'
  );
};

const webAppSessionsFrom = (value: unknown): WebAppSessions => {
  const res: WebAppSessions = {};

  if (isObject(value)) {
    for (const [sessionId, session] of Object.entries(value)) {
      if (isWebAppSession(session)) {
        res[sessionId] = session;
      }
    }
  }

  return res;
};

const supported = (): boolean => {
  return typeof navigator !== 'undefined' && !!navigator.locks && typeof sessionStorage !== 'undefined';
};

// Try to hold the lock of the given session for as long as we are running, and return whether we got it.
// Note: we may have to wait for the lock of our own session since our previous page (if the tab got reloaded) may not
//       have released it yet, but not for too long since it may also be held by another instance (if the tab got
//       duplicated).

const holdSessionLock = (sessionId: string, wait: boolean = false): Promise<boolean> => {
  return new Promise<boolean>((resolve) => {
    navigator.locks
      .request(
        `${SESSION_LOCK_PREFIX}${sessionId}`,
        wait ? { signal: AbortSignal.timeout(OWN_SESSION_LOCK_TIMEOUT) } : { ifAvailable: true },
        (lock: Lock | null) => {
          if (!lock) {
            resolve(false);

            return;
          }

          resolve(true);

          return new Promise<void>(() => {});
        }
      )
      .catch(() => {
        resolve(false);
      });
  });
};

const otherInstancesRunning = async (): Promise<boolean> => {
  try {
    const locks = await navigator.locks.query();

    return !!locks.held?.some((lock) => lock.name?.startsWith(SESSION_LOCK_PREFIX));
  } catch (error: unknown) {
    console.warn('OpenCOR: failed to query our Web locks:', formatError(error));

    return true;
  }
};

const newSessionId = (): string => {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).substring(2)}`;
};

let sessionId: string | null = null;

// Start our session and return the session to restore, if any (see Note #3 above).

export const start = async (): Promise<WebAppSession | null> => {
  if (!supported() || sessionId) {
    return null;
  }

  const sessions = webAppSessionsFrom(await webAppStorage.load(SESSIONS_STORAGE_KEY));
  const ownSessionId = sessionStorage.getItem(SESSION_ID_KEY);

  if (ownSessionId && (await holdSessionLock(ownSessionId, true))) {
    sessionId = ownSessionId;

    return sessions[ownSessionId] ?? null;
  }

  if (!(await otherInstancesRunning())) {
    const lastSession = Object.entries(sessions).sort(
      ([, session1], [, session2]) => session2.updatedAt - session1.updatedAt
    )[0];

    if (lastSession && (await holdSessionLock(lastSession[0]))) {
      sessionId = lastSession[0];

      sessionStorage.setItem(SESSION_ID_KEY, sessionId);

      return lastSession[1];
    }
  }

  const id = newSessionId();

  if (await holdSessionLock(id)) {
    sessionId = id;

    sessionStorage.setItem(SESSION_ID_KEY, sessionId);
  }

  return null;
};

// Update our session, if it has been started.

export const update = (files: WebAppSessionFile[], selectedFilePath: string): void => {
  if (!sessionId) {
    return;
  }

  const id = sessionId;

  void webAppStorage.update(SESSIONS_STORAGE_KEY, (oldValue: unknown): WebAppSessions => {
    const sessions = webAppSessionsFrom(oldValue);

    sessions[id] = { files, selectedFilePath, updatedAt: Date.now() };

    return Object.fromEntries(
      Object.entries(sessions)
        .sort(([, session1], [, session2]) => session2.updatedAt - session1.updatedAt)
        .slice(0, MAX_SESSIONS)
    );
  });
};
