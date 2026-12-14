import type { OpenCORSimulationDataValue } from '../../index';

import * as locApi from '../libopencor/locApi';

import * as common from './common';
import * as dependencies from './dependencies';
import { electronApi } from './electronApi';
import * as webAppFolders from './webAppFolders';

// Some file-related methods.

export interface DataUriInfo {
  res: boolean;
  fileName?: string;
  data?: Uint8Array;
  error?: string;
}

const zipDataFromDataUrl = (dataUrl: string | Uint8Array | File, mimeType: string): DataUriInfo => {
  // Make sure that we have a string data URL.

  if (dataUrl instanceof Uint8Array || dataUrl instanceof File) {
    return {
      res: false
    };
  }

  // Check whether we have a data URL of the given MIME type.

  const prefix = `data:${mimeType};base64,`;
  const res = dataUrl.startsWith(`#${prefix}`) || dataUrl.startsWith(prefix);

  if (!res) {
    return {
      res: false
    };
  }

  let decodedData: string;

  try {
    decodedData = atob(dataUrl.slice(prefix.length + (dataUrl.startsWith('#') ? 1 : 0)));
  } catch (error: unknown) {
    return {
      res: true,
      error: `The data URL contains invalid Base64 encoding (${common.formatMessage(common.formatError(error), false)}).`
    };
  }

  const data = Uint8Array.from(decodedData, (c) => c.charCodeAt(0));

  if (
    data.length < 4 ||
    data[0] !== 0x50 || // P
    data[1] !== 0x4b || // K
    data[2] !== 0x03 || // ETX
    data[3] !== 0x04 // EOT
  ) {
    return {
      res: true,
      error: `The data URL of MIME type ${mimeType} does not contain a ZIP file.`
    };
  }

  return {
    res: true,
    data
  };
};

export const zipCellmlDataUrl = async (dataUrl: string | Uint8Array | File): Promise<DataUriInfo> => {
  // Try to retrieve a CellML file from the given data URL.

  const mimeType = 'application/x.vnd.zip-cellml+zip';
  const zipDataUrl = zipDataFromDataUrl(dataUrl, mimeType);

  if (zipDataUrl.res) {
    if (!zipDataUrl.data) {
      return zipDataUrl;
    }

    // Unzip the data.

    try {
      const jsZip = new dependencies._jsZip();
      const zip = await jsZip.loadAsync(zipDataUrl.data);

      // Make sure that the ZIP file contains only one file.

      const fileNames = Object.keys(zip.files);

      if (fileNames.length !== 1) {
        return {
          res: true,
          error: `The data URL of MIME type ${mimeType} does not contain exactly one (CellML) file.`
        };
      }

      // Retrieve the CellML file.

      const fileName = fileNames[0] as string;
      const file = zip.files[fileName];

      if (!file || file.dir) {
        return {
          res: true,
          error: `The data URL of MIME type ${mimeType} does not contain a valid file.`
        };
      }

      // Return the CellML file data.

      return {
        res: true,
        fileName,
        data: await file.async('uint8array')
      };
    } catch (error: unknown) {
      return {
        res: true,
        error: `The data URL of MIME type ${mimeType} contains an invalid ZIP file (${common.formatMessage(common.formatError(error), false)}).`
      };
    }
  }

  // Not a data URL for a zipped CellML file.

  return {
    res: false
  };
};

export const omexDataUrl = (dataUrl: string | Uint8Array | File): DataUriInfo => {
  // Try to retrieve an OMEX file from the given data URL.

  const mimeType = 'application/zip';
  const zipDataUrl = zipDataFromDataUrl(dataUrl, mimeType);

  if (zipDataUrl.res) {
    if (!zipDataUrl.data) {
      return zipDataUrl;
    }

    return {
      res: true,
      data: zipDataUrl.data
    };
  }

  // Not a data URL for an OMEX file.

  return {
    res: false
  };
};

// Determine whether the given file is a CellDL file, i.e. an SVG file with some CellDL metadata.
// Note: we cache the result since this may get called a lot (e.g., to determine which views apply to the file). The
//       cache is keyed by File object (not by path) and a File object's contents never change, so it cannot get stale.

const isCellDLFileCache = new WeakMap<locApi.File, boolean>();

export const isCellDLFile = (file: locApi.File): boolean => {
  let res = isCellDLFileCache.get(file);

  if (res === undefined) {
    if (file.type() === locApi.FileType.UNKNOWN_FILE) {
      const contents = new TextDecoder().decode(file.contents());

      res = /<svg[\s>]/.test(contents) && /\bid\s*=\s*["']celldl-rdf-metadata["']/.test(contents);
    } else {
      res = false;
    }

    isCellDLFileCache.set(file, res);
  }

  return res;
};

// Determine the path of the given file.
// Note: in OpenCOR, a dropped file normally has a path, but it may not (e.g., if it was dragged from a Web browser or
//       from a ZIP file viewer), in which case it is given a made-up name (see common.DROPPED_FILE_PREFIX), which we
//       get as dataUrlFileName. Such a file then only exists in memory (see common.isInMemoryFilePath()).

export const filePath = (
  fileFilePathOrFileContents: string | Uint8Array | File,
  dataUrlFileName: string,
  dataUrlCounter: number
): string => {
  return dataUrlFileName
    ? dataUrlFileName
    : dataUrlCounter
      ? `${common.OMEX_PREFIX}${dataUrlCounter}`
      : fileFilePathOrFileContents instanceof File
        ? electronApi?.filePath(fileFilePathOrFileContents) || fileFilePathOrFileContents.name
        : typeof fileFilePathOrFileContents === 'string'
          ? fileFilePathOrFileContents
          : common.xxh64(fileFilePathOrFileContents);
};

const unresolvedFile = (
  fileFilePathOrFileContents: string | Uint8Array | File,
  dataUrlFileName: string,
  dataUrlCounter: number,
  signal?: AbortSignal
): Promise<locApi.File> => {
  if (typeof fileFilePathOrFileContents === 'string') {
    if (common.isUrl(fileFilePathOrFileContents)) {
      return new Promise((resolve, reject) => {
        // Fetch the URL through OpenCOR's CORS proxy or, if that fails, directly (see common.fetchThroughCorsProxy()),
        // unless the given signal gets aborted (e.g., if people cancel the loading of the file), in which case we give
        // up straightaway.

        common
          .fetchThroughCorsProxy(fileFilePathOrFileContents, 'file', signal)
          .then((response) => {
            if (response.ok) {
              return response.arrayBuffer();
            }

            throw new Error(
              `Failed to fetch the file through OpenCOR's CORS proxy. The server responded with a status of ${response.status}.`
            );
          })
          .then((arrayBuffer) => {
            const fileContents = new Uint8Array(arrayBuffer);

            resolve(
              new locApi.File(filePath(fileFilePathOrFileContents, dataUrlFileName, dataUrlCounter), fileContents)
            );
          })
          .catch((error: unknown) => {
            reject(new Error(common.formatError(error)));
          });
      });
    }

    return new Promise((resolve, reject) => {
      if (electronApi) {
        resolve(new locApi.File(filePath(fileFilePathOrFileContents, dataUrlFileName, dataUrlCounter)));
      } else {
        reject(new Error('Local files cannot be opened.'));
      }
    });
  }

  if (fileFilePathOrFileContents instanceof Uint8Array) {
    return new Promise((resolve) => {
      resolve(
        new locApi.File(
          filePath(fileFilePathOrFileContents, dataUrlFileName, dataUrlCounter),
          fileFilePathOrFileContents
        )
      );
    });
  }

  return new Promise((resolve, reject) => {
    fileFilePathOrFileContents
      .arrayBuffer()
      .then((arrayBuffer) => {
        const fileContents = new Uint8Array(arrayBuffer);

        resolve(new locApi.File(filePath(fileFilePathOrFileContents, dataUrlFileName, dataUrlCounter), fileContents));
      })
      .catch((error: unknown) => {
        reject(new Error(common.formatError(error)));
      });
  });
};

// Retrieve the contents of a file referenced by another one (e.g., a CellML file imported by another one), returning
// null if it cannot be retrieved.
// Note #1: OpenCOR's Web app has no access to the file system, so a local file can only be retrieved if it is in a
//          folder to which the user has granted access (see webAppFolders.ts).
// Note #2: a local file is only retrieved if requested (see resolveReferences()).

const referencedFileContents = async (
  path: string,
  localFileAllowed: boolean,
  signal?: AbortSignal
): Promise<Uint8Array | null> => {
  if (!common.isUrl(path)) {
    return localFileAllowed ? webAppFolders.fileContents(path) : null;
  }

  try {
    const response = await common.fetchThroughCorsProxy(path, 'file', signal);

    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch (error: unknown) {
    signal?.throwIfAborted();

    console.warn(`OpenCOR: failed to retrieve the referenced file '${path}':`, common.formatError(error));

    return null;
  }
};

// Resolve the references of the given file in OpenCOR's Web app (e.g., the imports of a CellML file or the model
// sources of a SED-ML file), which OpenCOR resolves itself (see locApi.File.resolveReferences()).
// Note: only a local file (i.e. a file that the user opened from their computer) can reference a local file (i.e. a
//       file in a folder to which the user has granted access). Indeed, any other file (e.g., a remote file or a file
//       opened using a data URL) may come from anyone (e.g., through a link), so it must not be able to read the user's
//       files, even if they would never leave the Web browser.

export const resolveReferences = async (
  file: locApi.File,
  localFileAllowed: boolean,
  signal?: AbortSignal
): Promise<void> => {
  if (!electronApi) {
    await file.resolveReferences((path: string) => referencedFileContents(path, localFileAllowed, signal));
  }
};

// Retrieve a file and, in OpenCOR's Web app, resolve its references (e.g., the imports of a CellML file or the model
// sources of a SED-ML file), which OpenCOR resolves itself (see locApi.File.resolveReferences()).
// Note #1: the file is a local file (see resolveReferences()) if it is a File object, i.e. if the user opened it from
//          their computer.
// Note #2: if something goes wrong while resolving the references of the file (e.g., if the given signal gets aborted),
//          then we must release the file since we are going to throw, i.e. the caller won't be able to release it.

export const file = async (
  fileFilePathOrFileContents: string | Uint8Array | File,
  dataUrlFileName: string,
  dataUrlCounter: number,
  signal?: AbortSignal
): Promise<locApi.File> => {
  const res = await unresolvedFile(fileFilePathOrFileContents, dataUrlFileName, dataUrlCounter, signal);

  try {
    await resolveReferences(res, fileFilePathOrFileContents instanceof File, signal);
  } catch (error: unknown) {
    res.release();

    throw error;
  }

  return res;
};

// A method to retrieve the simulation data information for a given name from an instance task.

export enum SimulationDataInfoType {
  UNKNOWN,
  VOI,
  STATE,
  RATE,
  CONSTANT,
  COMPUTED_CONSTANT,
  ALGEBRAIC
}

export interface SimulationDataInfo {
  type: SimulationDataInfoType;
  index: number;
}

// A sentinel value to represent the absence of simulation data information.

export const NoSimulationDataInfo: SimulationDataInfo = {
  type: SimulationDataInfoType.UNKNOWN,
  index: -1
};

// A method to check whether the given simulation data information is the sentinel value.

export const isNoSimulationDataInfo = (info: SimulationDataInfo): boolean => {
  return info === NoSimulationDataInfo;
};

// A method to retrieve the simulation data information of all the simulation data of an instance task, indexed by name.
// Note: this is much faster than looking up the simulation data information of several names one by one since
//       retrieving a name requires a call to libOpenCOR (and, with the C++ version of libOpenCOR, a round trip through
//       our preload script). Also, should several simulation data share the same name, the first one wins.

export const simulationDataInfos = (instanceTask: locApi.SedInstanceTask): Map<string, SimulationDataInfo> => {
  const res = new Map<string, SimulationDataInfo>();
  const addSimulationDataInfo = (name: string, type: SimulationDataInfoType, index: number): void => {
    if (name && !res.has(name)) {
      res.set(name, { type, index });
    }
  };

  addSimulationDataInfo(instanceTask.voiName(), SimulationDataInfoType.VOI, -1);

  const stateCount = instanceTask.stateCount();

  for (let i = 0; i < stateCount; ++i) {
    addSimulationDataInfo(instanceTask.stateName(i), SimulationDataInfoType.STATE, i);
  }

  const rateCount = instanceTask.rateCount();

  for (let i = 0; i < rateCount; ++i) {
    addSimulationDataInfo(instanceTask.rateName(i), SimulationDataInfoType.RATE, i);
  }

  const constantCount = instanceTask.constantCount();

  for (let i = 0; i < constantCount; ++i) {
    addSimulationDataInfo(instanceTask.constantName(i), SimulationDataInfoType.CONSTANT, i);
  }

  const computedConstantCount = instanceTask.computedConstantCount();

  for (let i = 0; i < computedConstantCount; ++i) {
    addSimulationDataInfo(instanceTask.computedConstantName(i), SimulationDataInfoType.COMPUTED_CONSTANT, i);
  }

  const algebraicVariableCount = instanceTask.algebraicVariableCount();

  for (let i = 0; i < algebraicVariableCount; ++i) {
    addSimulationDataInfo(instanceTask.algebraicVariableName(i), SimulationDataInfoType.ALGEBRAIC, i);
  }

  return res;
};

// A method to create a function that retrieves the simulation data information for a given name from an instance task.
// Note: the function builds (and caches) the simulation data information of all the simulation data of the instance
//       task the first time it is called (see simulationDataInfos()), after which looking up a name doesn't involve
//       libOpenCOR anymore. The names of simulation data don't change when a document gets reinstantiated (since model
//       changes and simulation settings only affect values), so the cache remains valid for as long as the document is
//       used, even if the function is then called with the instance task of a new instance.

export const simulationDataInfoLookup = (): ((
  instanceTask: locApi.SedInstanceTask,
  name: string
) => SimulationDataInfo) => {
  let cache: Map<string, SimulationDataInfo> | null = null;

  return (instanceTask: locApi.SedInstanceTask, name: string): SimulationDataInfo => {
    cache ??= simulationDataInfos(instanceTask);

    return cache.get(name) ?? NoSimulationDataInfo;
  };
};

// A method to retrieve the simulation data value for a given name from an instance task.

export const simulationDataValue = (
  instanceTask: locApi.SedInstanceTask,
  info: SimulationDataInfo,
  start?: number,
  end?: number
): OpenCORSimulationDataValue => {
  // Note: start and end allow us to retrieve only some of the values (e.g., those that have been computed since we last
  //       retrieved some while a simulation is running), see locApi.SedInstanceTask.voi() for instance.

  switch (info.type) {
    case SimulationDataInfoType.VOI:
      return {
        data: instanceTask.voi(start, end),
        unit: instanceTask.voiUnit()
      };
    case SimulationDataInfoType.STATE:
      return {
        data: instanceTask.state(info.index, start, end),
        unit: instanceTask.stateUnit(info.index)
      };
    case SimulationDataInfoType.RATE:
      return {
        data: instanceTask.rate(info.index, start, end),
        unit: instanceTask.rateUnit(info.index)
      };
    case SimulationDataInfoType.CONSTANT:
      return {
        data: instanceTask.constant(info.index, start, end),
        unit: instanceTask.constantUnit(info.index)
      };
    case SimulationDataInfoType.COMPUTED_CONSTANT:
      return {
        data: instanceTask.computedConstant(info.index, start, end),
        unit: instanceTask.computedConstantUnit(info.index)
      };
    case SimulationDataInfoType.ALGEBRAIC:
      return {
        data: instanceTask.algebraicVariable(info.index, start, end),
        unit: instanceTask.algebraicVariableUnit(info.index)
      };
    default:
      return { ...common.UNDEFINED_SIMULATION_DATA_VALUE };
  }
};
