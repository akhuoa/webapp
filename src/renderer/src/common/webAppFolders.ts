import { formatError, hasFilePermission } from './common';
import * as webAppStorage from './webAppStorage';

// The folders to which the user has granted OpenCOR's Web app access, so that it can read the files in them (e.g., the
// files imported by a CellML file), which a Web browser doesn't otherwise let a Web page do.
// Note #1: a folder can only be granted access to using the directory picker of the File System Access API (only
//          Chromium-based Web browsers have it).
// Note #2: our folders are stored in our storage (see webAppStorage.ts), so that they are kept between sessions and
//          shared by all the instances of OpenCOR's Web app. The Web browser may, however, ask the user to grant access
//          to a folder again (e.g., in a new session), which requires a user activation (e.g., a click).
// Note #3: each folder has a root, i.e. a name that is unique amongst our folders (e.g., "models" or, if there is
//          already a folder with that name, "models (2)"), which is to be the first component of the path of a file in
//          that folder (e.g., "/models/units.cellml"), since a Web browser doesn't tell us the actual path of a folder.

export const FOLDERS_STORAGE_KEY = 'folders';

export interface WebAppFolder {
  root: string;
  handle: FileSystemDirectoryHandle;
}

interface WindowWithDirectoryPicker {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

export const hasDirectoryPicker = (): boolean => {
  return typeof window !== 'undefined' && !!(window as unknown as WindowWithDirectoryPicker).showDirectoryPicker;
};

// Retrieve our folders from the given stored value, ignoring anything that is not a folder (e.g., if our storage got
// corrupted).

const foldersFrom = (value: unknown): WebAppFolder[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (folder: unknown): folder is WebAppFolder =>
      !!folder &&
      typeof (folder as WebAppFolder).root === 'string' &&
      typeof FileSystemDirectoryHandle !== 'undefined' &&
      (folder as WebAppFolder).handle instanceof FileSystemDirectoryHandle
  );
};

export const folders = async (): Promise<WebAppFolder[]> => {
  return foldersFrom(await webAppStorage.load(FOLDERS_STORAGE_KEY));
};

// Call the given callback whenever our folders get updated by an instance of OpenCOR's Web app (see
// webAppStorage.onChange()).

export const onChange = (callback: () => void): (() => void) | undefined => {
  return webAppStorage.onChange(FOLDERS_STORAGE_KEY, callback);
};

// Let the user pick a folder to grant access to, and return it (or the folder to which access was already granted, if
// it is the same), or null if the user cancelled or if something went wrong.
// Note #1: this requires a user activation (e.g., a click), so it should only be called in response to one.
// Note #2: we only need to read files, so we only ask for read access.
// Note #3: we check whether access was already granted to the picked folder before updating our folders since
//          FileSystemHandle.isSameEntry() is asynchronous while webAppStorage.update() expects a synchronous updater.
//          So, two instances of OpenCOR's Web app could, in theory, add the same folder at the same time, in which case
//          that folder would simply have two roots.

const uniqueRoot = (name: string, existingFolders: WebAppFolder[]): string => {
  const roots = new Set(existingFolders.map((folder: WebAppFolder) => folder.root));
  const baseRoot = name || 'folder';
  let res = baseRoot;

  for (let i = 2; roots.has(res); ++i) {
    res = `${baseRoot} (${i})`;
  }

  return res;
};

export const grantFolderAccess = async (): Promise<WebAppFolder | null> => {
  const showDirectoryPicker = (window as unknown as WindowWithDirectoryPicker).showDirectoryPicker;

  if (!showDirectoryPicker) {
    return null;
  }

  let handle: FileSystemDirectoryHandle;

  try {
    handle = await showDirectoryPicker({ mode: 'read' });
  } catch (error: unknown) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      console.warn('OpenCOR: failed to pick a folder:', formatError(error));
    }

    return null;
  }

  for (const folder of await folders()) {
    try {
      if (await folder.handle.isSameEntry(handle)) {
        return folder;
      }
    } catch (error: unknown) {
      console.warn(`OpenCOR: failed to compare folders '${folder.root}' and '${handle.name}':`, formatError(error));
    }
  }

  let res: WebAppFolder | null = null;

  const newFolders = await webAppStorage.update(FOLDERS_STORAGE_KEY, (oldValue: unknown) => {
    const oldFolders = foldersFrom(oldValue);

    res = { root: uniqueRoot(handle.name, oldFolders), handle };

    return [...oldFolders, res];
  });

  return newFolders ? res : null;
};

// Forget the folder with the given root or all our folders, so that OpenCOR's Web app no longer reads files from them.
// Note: a Web browser doesn't let us revoke the permission that it gave us to read a folder, but we no longer keep its
//       handle, so we can no longer use that permission.

export const forgetFolder = async (root: string): Promise<void> => {
  await webAppStorage.update(FOLDERS_STORAGE_KEY, (oldValue: unknown) =>
    foldersFrom(oldValue).filter((folder: WebAppFolder) => folder.root !== root)
  );
};

export const forgetAllFolders = async (): Promise<void> => {
  await webAppStorage.update(FOLDERS_STORAGE_KEY, () => []);
};

// Determine the outermost folder that contains the given file, if any, along with the path of the file within it.
// Note: a file may be in several of our folders (e.g., if access was granted to both a folder and one of its
//       subfolders), in which case we use the outermost one, so that the path of the file doesn't depend on the order
//       in which access was granted to those folders, and so that as many of its references as possible (e.g.,
//       "../units.cellml") can be resolved.

const outermostFolder = async (
  fileHandle: FileSystemFileHandle
): Promise<{ folder: WebAppFolder; components: string[] } | null> => {
  let res: { folder: WebAppFolder; components: string[] } | null = null;

  for (const folder of await folders()) {
    try {
      const components = await folder.handle.resolve(fileHandle);

      if (components && (!res || components.length > res.components.length)) {
        res = { folder, components };
      }
    } catch (error: unknown) {
      console.warn(`OpenCOR: failed to look for '${fileHandle.name}' in '${folder.root}':`, formatError(error));
    }
  }

  return res;
};

// Determine whether the given folder contains the given file, be it directly or in one of its subfolders.

export const folderHasFile = async (folder: WebAppFolder, fileHandle: FileSystemFileHandle): Promise<boolean> => {
  try {
    return !!(await folder.handle.resolve(fileHandle));
  } catch (error: unknown) {
    console.warn(`OpenCOR: failed to look for '${fileHandle.name}' in '${folder.root}':`, formatError(error));

    return false;
  }
};

// Determine the folder that contains the given file, if any (see outermostFolder()).

export const fileFolder = async (fileHandle: FileSystemFileHandle): Promise<WebAppFolder | null> => {
  return (await outermostFolder(fileHandle))?.folder ?? null;
};

// Determine the path of the given file in our folders, i.e. its path within the folder that contains it (see
// outermostFolder()) prefixed with the root of that folder (e.g., "/models/components/component.cellml"), or null if it
// is in none of our folders.

export const folderFilePath = async (fileHandle: FileSystemFileHandle): Promise<string | null> => {
  const res = await outermostFolder(fileHandle);

  return res ? `/${[res.folder.root, ...res.components].join('/')}` : null;
};

// Split the given path into its components, whatever its directory separators (e.g., "/path/to/models/model.cellml" or
// "C:\path\to\models\model.cellml"), ignoring empty components (e.g., those of "//").

export const pathComponents = (path: string): string[] => {
  return path.split(/[\\/]/).filter((component: string) => component !== '');
};

// Determine whether the given path is that of a file in the given folder (see folderFilePath()), once its dot segments
// have been resolved (e.g., "/models/sub/../units.cellml" is in the "models" folder while "/models/../units.cellml" is
// not).

export const isFolderPath = (path: string, folder: WebAppFolder): boolean => {
  if (!path.startsWith('/')) {
    return false;
  }

  const components: string[] = [];

  for (const component of pathComponents(path)) {
    if (component === '..') {
      components.pop();
    } else if (component !== '.') {
      components.push(component);
    }
  }

  return components.length > 1 && components[0] === folder.root;
};

// Determine where the file at the given path might be in our folders, i.e. in which folder and at which path within it.
// The given path can either be a path in our folders (e.g., "/models/sub/model.cellml", see folderFilePath()) or an
// actual path (e.g., "/path/to/models/sub/model.cellml"), since people may type or paste the latter.
// Note #1: a Web browser doesn't tell us the actual path of a folder, so we look for the components of the given path
//          that match either the root or the name of one of our folders (e.g., "models"), and consider the components
//          that follow it as the path of the file within that folder (e.g., "sub/model.cellml").
// Note #2: there may be several candidates (e.g., if access was granted to both a folder and one of its subfolders), in
//          which case they are returned from the outermost one to the innermost one, i.e. in the order in which they
//          should be tried.

interface FileCandidate {
  folder: WebAppFolder;
  components: string[];
}

const fileCandidates = (path: string, foldersToSearch: WebAppFolder[]): FileCandidate[] => {
  const components = pathComponents(path);
  const res: FileCandidate[] = [];

  for (let i = 0; i < components.length - 1; ++i) {
    for (const folder of foldersToSearch) {
      if (components[i] === folder.root || components[i] === folder.handle.name) {
        res.push({ folder, components: components.slice(i + 1) });
      }
    }
  }

  return res;
};

// Retrieve the handle of the file at the given path in our folders (see fileCandidates()), or return null if there is
// no such file or if it cannot be accessed.
// Note: we can only access a file if we have permission to read its folder, which we ask the user for, if requested,
//       but that requires a user activation (e.g., a click, see webAppFolders.ts), so it should only be requested in
//       response to one.

const candidateFileHandle = async (
  candidate: FileCandidate,
  requestPermission: boolean
): Promise<FileSystemFileHandle | null> => {
  const components = [...candidate.components];
  const fileName = components.pop();

  if (!fileName) {
    return null;
  }

  try {
    if (!(await hasFilePermission(candidate.folder.handle, 'read', requestPermission))) {
      return null;
    }

    let directoryHandle = candidate.folder.handle;

    for (const component of components) {
      directoryHandle = await directoryHandle.getDirectoryHandle(component);
    }

    return await directoryHandle.getFileHandle(fileName);
  } catch (error: unknown) {
    if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
      console.warn(
        `OpenCOR: failed to access '${components.join('/')}/${fileName}' in '${candidate.folder.root}':`,
        formatError(error)
      );
    }

    return null;
  }
};

export const fileHandle = async (
  path: string,
  requestPermission: boolean = false
): Promise<FileSystemFileHandle | null> => {
  for (const candidate of fileCandidates(path, await folders())) {
    const res = await candidateFileHandle(candidate, requestPermission);

    if (res) {
      return res;
    }
  }

  return null;
};

// Retrieve the contents of the file at the given path in our folders, or return null if there is no such file or if it
// cannot be read (see fileHandle()).

export const fileContents = async (path: string): Promise<Uint8Array | null> => {
  const handle = await fileHandle(path);

  if (!handle) {
    return null;
  }

  try {
    return new Uint8Array(await (await handle.getFile()).arrayBuffer());
  } catch (error: unknown) {
    console.warn(`OpenCOR: failed to read '${path}':`, formatError(error));

    return null;
  }
};
