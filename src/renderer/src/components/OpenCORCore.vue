<template>
  <div class="opencor-shadow-root" :class="[theme.useDarkMode() ? 'opencor-dark-mode' : 'opencor-light-mode', theme.useThemeChanging() ? 'opencor-theme-changing' : '', hostFont ? 'opencor-host-font' : '', iosInstalledApp ? 'opencor-ios-installed-app' : '']">
    <SafeBlockUIWidget ref="safeBlockUiRef" class="opencor" :class="{ 'with-main-menu': isFullWebApp, [FOCUS_RING_HIDDEN_CLASS]: focusRingHidden }"
      :blocked="compBlockUiEnabled"
      aria-busy="false"
      @click="activateInstance"
      @focus="activateInstance"
      @focusin="activateInstance"
      @keydown="activateInstance"
      @mousedown="activateInstance"
    >
      <ToastWidget :id="toastId" :class="compIsActiveApp ? 'visible' : 'invisible'"
        :group="toastId"
        :pt="TOAST_PT"
      >
        <template #container="{ message, closeCallback }">
          <ToastMessageWidget :message="message" @close="closeCallback" />
        </template>
      </ToastWidget>
      <BackgroundComponent v-show="compBackgroundVisible" />
      <IssuesView v-if="compIssues.length" class="m-4" style="height: calc(100% - 2rem);" :issues="compIssues" />
      <div v-else class="h-full flex flex-col"
        @dragenter="onDragEnter"
        @dragover="onDragOver"
        @drop.prevent="onDrop"
      >
        <input ref="filesRef" type="file" multiple style="display: none;" @change="onChange" />
        <DragNDropComponent v-if="dragAndDropVisible" :fileCount="dragAndDropFileCount" @leave="dragAndDropVisible = false" />
        <MainMenu ref="mainMenuRef" v-if="isFullWebApp"
          :hasFiles="hasFiles"
          :hasSeveralFiles="hasSeveralFiles"
          :canSave="canSave"
          :canSaveAs="canSaveAs"
          :folderRoots="folderRoots"
          :recentFilePaths="recentFilePaths"
          @about="onAboutMenu"
          @changelog="onChangelogMenu"
          @open="onOpenMenu"
          @openLocation="onOpenLocationMenu"
          @grantFolderAccess="onGrantFolderAccessMenu"
          @forgetFolder="onForgetFolderMenu"
          @forgetAllFolders="onForgetAllFoldersMenu"
          @openSampleLorenz="onOpenSampleLorenzMenu"
          @reopen="onReopenMenu"
          @clearRecentFiles="onClearRecentFilesMenu"
          @save="onSaveMenu"
          @saveAs="onSaveAsMenu"
          @download="onDownloadMenu"
          @nextFile="onNextFileMenu"
          @previousFile="onPreviousFileMenu"
          @close="onCloseMenu"
          @closeAll="onCloseAllMenu"
          @settings="onSettingsMenu"
          @updateAvailable="onUpdateAvailable"
        />
        <!-- TODO: enable once our GitHub integration is fully ready.
        <div v-if="firebaseConfig && !omex">
          <div class="absolute top-1 right-1 z-999">
            <Button icon="pi pi-github" outlined severity="secondary" :class="octokit ? 'connected-to-github' : 'disconnected-from-github'" rounded @click="onGitHubButtonClick" />
          </div>
          <YesNoQuestionDialog
            v-model:visible="disconnectFromGitHubVisible"
            title="Disconnect from GitHub"
            question="You are about to disconnect from GitHub. Do you want to continue?"
            severity="danger"
            yesLabel="Disconnect"
            noLabel="Cancel"
            @yes="onDisconnectFromGitHub"
            @no="disconnectFromGitHubVisible = false"
          />
        </div>
        -->
        <ContentsComponent ref="contentsRef" class="grow min-h-0"
          @fileClosed="onFileClosed"
          @fileOpened="onFileOpened"
          :recentFilePaths="startScreenRecentFilePaths"
          @open="onStartScreenOpen"
          @openFile="openFile"
          @openRecentFile="onStartScreenOpenRecentFile"
          @openLocation="onStartScreenOpenLocation"
          @openSampleLorenz="onStartScreenOpenSampleLorenz"
          @removeRecentFile="onStartScreenRemoveRecentFile"
          @simulationData="emitSimulationData"
        />
        <BlockingMessageComponent class="app-blocking-message initialising-opencor-message" v-show="initialisingOpencorMessageVisible" message="Initialising OpenCOR..." :progress="initialisation.progress.value" />
        <BlockingMessageComponent class="app-blocking-message" v-if="loadingModelMessageVisible" message="Loading model..." cancellable :cancelFocused="!omex" @cancel="cancelRemoteModelLoads" />
        <BlockingMessageComponent class="app-blocking-message" v-if="loadingExternalDataVisible" message="Loading external data..." cancellable @cancel="cancelExternalDataLoads" />
        <BlockingMessageComponent class="app-blocking-message" v-show="opencorMessageVisible" :message="opencorMessageMessage" :progress="opencorMessageProgress" />
        <OkMessageDialog v-model:visible="updateErrorVisible"
          :title="updateErrorTitle"
          :message="updateErrorIssue"
          severity="danger"
          @ok="onUpdateErrorDialogClose"
        />
        <UpdateAvailableDialog v-model:visible="updateAvailableVisible"
          :version="updateVersion"
          :reloading="updateReloading"
          @downloadAndInstall="onDownloadAndInstall"
          @reload="onReload"
          @close="updateAvailableVisible = false"
        />
        <UpdateDownloadProgressDialog v-model:visible="updateDownloadProgressVisible"
          :version="updateVersion"
          :percent="updateDownloadPercent"
          :transferred="updateDownloadTransferred"
          :total="updateDownloadTotal"
          :installing="updateInstalling"
          @cancel="onCancelUpdateDownload"
        />
        <OkMessageDialog v-model:visible="updateNotAvailableVisible"
          title="Check for Updates"
          message="You are using the latest version of OpenCOR."
          severity="success"
          @ok="updateNotAvailableVisible = false"
        />
        <OpenLocationDialog v-model:visible="openLocationVisible"
          :folderNames="folderNames"
          @openLocation="onOpenLocation"
          @close="openLocationVisible = false"
        />
        <SettingsDialog v-model:visible="settingsVisible"
          @close="settingsVisible = false"
        />
        <YesNoQuestionDialog v-model:visible="resetAllVisible"
          title="Reset All"
          question="All of your settings will be reset and OpenCOR will restart. Do you want to continue?"
          severity="danger"
          yesLabel="Reset All"
          noLabel="Cancel"
          @yes="onResetAll"
          @no="resetAllVisible = false"
        />
        <ChangelogDialog v-model:visible="changelogVisible"
          @close="changelogVisible = false"
        />
        <AboutDialog v-model:visible="aboutVisible"
          @close="aboutVisible = false"
        />
      </div>
    </SafeBlockUIWidget>
  </div>
</template>

<script setup lang="ts">
/* TODO: enable once our GitHub integration is fully ready.
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import { Octokit } from 'octokit';
*/
import { useToast } from 'primevue/usetoast';
import * as vue from 'vue';

import type {
  OpenCOREmits,
  OpenCORExternalDataEvent,
  OpenCORProps,
  OpenCORSimulationDataEvent,
  OpenCORTheme
} from '../../index';

import celldlIcon from '../assets/celldl.svg?inline';
import * as changelog from '../common/changelog';
import * as common from '../common/common';
import {
  ESCAPE_KEY_OVERLAYS,
  ESCAPE_KEY_TOOLTIPS,
  FULL_URI_SCHEME,
  FULL_WEB_URI_SCHEME,
  LONG_DELAY,
  MAX_RECENT_FILES,
  SHORT_DELAY
} from '../common/constants';
import { electronApi } from '../common/electronApi';
import { FOCUS_RING_HIDDEN_CLASS, hasFocusRing, isTextEntry } from '../common/focusRing';
/* TODO: enable once our GitHub integration is fully ready.
import firebaseConfig, { missingFirebaseKeys } from '../common/firebaseConfig';
*/
import * as initialisation from '../common/initialisation';
import * as locCommon from '../common/locCommon';
import { settings } from '../common/settings';
import { useShadowCompat } from '../common/shadowCompat';
import { toShadowValue } from '../common/shadowCss';
import { useShadowStyles } from '../common/shadowStyles';
import * as version from '../common/version';
import { useViewRegistry, ViewCategory } from '../common/viewRegistry';
import * as vueCommon from '../common/vueCommon';
import * as webAppFolders from '../common/webAppFolders';
import * as webAppSession from '../common/webAppSession';
import * as webAppStorage from '../common/webAppStorage';
import ContentsComponent from '../components/ContentsComponent.vue';
import { provideOpenCORContext } from '../components/OpenCORContext';
import { provideOpenCORMessage } from '../components/OpenCORMessage';
import { type OpenCORToastMessageOptions, provideOpenCORToast, toastIssueDetail } from '../components/OpenCORToast';
import * as locApi from '../libopencor/locApi';

import { provideDialogState } from './dialogs/BaseDialog.vue';
import IssuesView from './views/IssuesView.vue';
import SimulationExperimentInteractiveView from './views/SimulationExperimentInteractiveView.vue';
import SimulationExperimentStandardView from './views/SimulationExperimentStandardView.vue';
import SafeBlockUIWidget from './widgets/SafeBlockUIWidget.vue';
import ToastWidget from './widgets/ToastWidget.vue';
import MainMenu from './MainMenu.vue';

const props = defineProps<OpenCORProps>();

const emit = defineEmits<OpenCOREmits>();

const contentsRef = vue.ref<InstanceType<typeof ContentsComponent> | null>(null);

// Methods to handle external data.

const addExternalData = (csv: string, voiExpression: string | undefined, modelParameters: string[]): void => {
  const contents = contentsRef.value;

  if (!contents) {
    emit('externalData', {
      type: 'issue',
      csv,
      issues: ['No contents available.']
    });

    return;
  }

  const isRemoteExternalData = common.isUrl(csv);

  if (isRemoteExternalData) {
    ++externalDataLoadsCount.value;

    loadingExternalDataVisible.value = true;
  }

  contents
    .addExternalData(
      csv,
      voiExpression,
      modelParameters,
      isRemoteExternalData ? externalDataLoadsAbortController.signal : undefined
    )
    .then((res: OpenCORExternalDataEvent) => {
      emit('externalData', res);
    })
    .finally(() => {
      if (isRemoteExternalData) {
        --externalDataLoadsCount.value;

        loadingExternalDataVisible.value = externalDataLoadsCount.value > 0;
      }
    });
};

// Methods to handle simulation data tracking.

const trackedSimulationData = vue.ref<string[]>([]);

const trackSimulationData = (modelParameters: string[]): void => {
  if (!props.omex) {
    return;
  }

  for (const modelParameter of modelParameters) {
    if (!trackedSimulationData.value.includes(modelParameter)) {
      trackedSimulationData.value.push(modelParameter);
    }
  }

  emitSimulationData();
};

const untrackSimulationData = (modelParameters: string[]): void => {
  if (!props.omex) {
    return;
  }

  trackedSimulationData.value = trackedSimulationData.value.filter((mp) => !modelParameters.includes(mp));
};

const untrackAllSimulationData = (): void => {
  if (!props.omex) {
    return;
  }

  trackedSimulationData.value = [];
};

const emitSimulationData = (): void => {
  if (!trackedSimulationData.value.length) {
    return;
  }

  const contents = contentsRef.value;

  if (!contents) {
    emit('simulationData', {
      type: 'issue',
      simulationData: common.emptySimulationData(trackedSimulationData.value),
      issues: ['No contents available.']
    });

    return;
  }

  contents.simulationData(trackedSimulationData.value).then((res: OpenCORSimulationDataEvent) => {
    emit('simulationData', res);
  });
};

// Methods to handle files.

const onFileOpened = (filePath: string): void => {
  removeRecentFile(filePath);

  emit('file', { type: 'opened', filePath, issues: [] });
};

const onFileClosed = (filePath: string, fileHandle?: FileSystemFileHandle): void => {
  addRecentFile(filePath, fileHandle);

  emit('file', { type: 'closed', filePath, issues: [] });
};

// Exposed methods.

defineExpose({
  // General methods.

  changelog: changelog.changelog,

  // Simulation-only methods.

  addExternalData,
  trackSimulationData,
  untrackSimulationData,
  untrackAllSimulationData
});

// Internal methods.

const { isDialogActive } = provideDialogState();

const safeBlockUiRef = vue.ref<InstanceType<typeof SafeBlockUIWidget> | null>(null);
const mainMenuRef = vue.ref<InstanceType<typeof MainMenu> | null>(null);
const filesRef = vue.shallowRef<HTMLElement | null>(null);
const issues = vue.ref<locApi.Issue[]>([]);
const compIssues = vue.computed<locApi.Issue[]>(() => {
  return [...initialisation.issues.value, ...issues.value];
});
const activeInstanceUid = vueCommon.activeInstanceUid();
const connectingToGitHub = vue.ref<boolean>(false);
/* TODO: enable once our GitHub integration is fully ready.
const octokit = vue.ref<Octokit | null>(null);
*/
const initialisingOpencorMessageVisible = vue.ref<boolean>(true);
const loadingModelMessageVisible = vue.ref<boolean>(false);
const remoteModelLoadsCount = vue.ref<number>(0);
let remoteModelLoadsAbortController = new AbortController();
const loadingExternalDataVisible = vue.ref<boolean>(false);
const externalDataLoadsCount = vue.ref<number>(0);
let externalDataLoadsAbortController = new AbortController();

// Keep track of which instance of OpenCOR is currently active.

const activateInstance = (): void => {
  activeInstanceUid.value = crtInstanceUid;
};

const compIsActiveApp = vue.computed<boolean>(() => {
  return activeInstanceUid.value === crtInstanceUid;
});

// Keep track of what needs to be cleaned up when we get unmounted (e.g., when OpenCOR is used as a library or during
// development with hot module replacement), i.e. our Electron API listeners (which would otherwise keep us alive and
// get called for an unmounted instance), our timers, and our watchers that are not bound to our component.

const cleanups: (() => void)[] = [];

const trackCleanup = (cleanup: (() => void) | undefined): void => {
  if (cleanup) {
    cleanups.push(cleanup);
  }
};

const setTrackedTimeout = (callback: () => void, delay: number): void => {
  const timeoutId = window.setTimeout(callback, delay);

  trackCleanup(() => {
    window.clearTimeout(timeoutId);
  });
};

// Cancel the loading of the remote models that are being loaded, if any (e.g., if their server is not responding).
// Note: we use a new abort controller for the remote models that will be loaded next, so that they don't get cancelled
//       straightaway.

const cancelRemoteModelLoads = (): void => {
  remoteModelLoadsAbortController.abort();

  remoteModelLoadsAbortController = new AbortController();
};

// Cancel the loading of the remote external data that is being loaded, if any (see cancelRemoteModelLoads()).
// Note: unlike our Cancel button for remote models, our Cancel button for remote external data never gets the keyboard
//       focus since external data can only be added when OpenCOR is embedded in a page (i.e. in simulation-only mode),
//       from which we don't want to take the keyboard focus.

const cancelExternalDataLoads = (): void => {
  externalDataLoadsAbortController.abort();

  externalDataLoadsAbortController = new AbortController();
};

vue.onUnmounted(() => {
  remoteModelLoadsAbortController.abort();
  externalDataLoadsAbortController.abort();

  for (const cleanup of cleanups) {
    cleanup();
  }

  cleanups.length = 0;
});

// Enable/disable the UI from Electron.

const electronUiEnabled = vue.ref<boolean>(true);

trackCleanup(
  electronApi?.onEnableDisableUi((enable: boolean) => {
    electronUiEnabled.value = enable;

    // Note: our main process enables/disables our main menu itself before letting us know, but whether our main menu
    //       should be enabled also depends on our own UI (see compUiEnabled below), so we enable/disable it accordingly
    //       (our watcher below wouldn't do it if compUiEnabled didn't change, e.g., if our UI is still blocked).

    common.enableDisableMainMenu(compUiEnabled.value);
  })
);

// Provide access to our message features.
// Note: this must be done before compBlockUiEnabled is computed below since it relies on opencorMessageVisible.

const {
  visible: opencorMessageVisible,
  message: opencorMessageMessage,
  progress: opencorMessageProgress
} = provideOpenCORMessage();

// Block the user's input once the user has confirmed that OpenCOR can be quit (or restarted), until it actually is.
// Note #1: our main process doesn't quit OpenCOR straight away (e.g., on macOS, an update gets fetched by Squirrel.Mac
//          before being installed), and the user might otherwise modify a file in the meantime (e.g., by undoing
//          something in a CellDL file), in which case the modification would be lost without the user having been asked
//          whether to save it.
// Note #2: we intercept the user's input before anything else can handle it, i.e. during the capture phase of our
//          window, using listeners that are added before anything else gets a chance to add its own (since the
//          listeners of a given target and phase are called in the order in which they were added), e.g., before CellDL
//          Editor gets loaded. We also disable our main menu (see compUiEnabled below), so that the user cannot, for
//          instance, paste something using it.
// Note #3: our main process may not quit OpenCOR after all (e.g., if an update couldn't be installed), in which case we
//          unblock the user's input.

const USER_INPUT_EVENT_TYPES = [
  'auxclick',
  'beforeinput',
  'click',
  'contextmenu',
  'cut',
  'dblclick',
  'dragstart',
  'drop',
  'input',
  'keydown',
  'keypress',
  'keyup',
  'mousedown',
  'mousemove',
  'mouseup',
  'paste',
  'pointerdown',
  'pointermove',
  'pointerup',
  'touchend',
  'touchmove',
  'touchstart',
  'wheel'
];

const userInputBlocked = vue.ref<boolean>(false);

if (electronApi) {
  const blockUserInput = (event: Event): void => {
    if (userInputBlocked.value) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  for (const eventType of USER_INPUT_EVENT_TYPES) {
    window.addEventListener(eventType, blockUserInput, { capture: true, passive: false });
  }

  trackCleanup(() => {
    for (const eventType of USER_INPUT_EVENT_TYPES) {
      window.removeEventListener(eventType, blockUserInput, { capture: true });
    }
  });
}

// Determine whether the component UI should be blocked/enabled.
// Note: compBlockUiEnabled is used to determine whether PrimeVue's BlockUI component should be enabled, whereas
//       compUiEnabled is used to determine whether the UI should be enabled (it checks whether various dialogs are
//       visible since those dialogs block the UI). Whether a dialog is visible or not is tracked in compUiEnabled
//       rather than compBlockUiEnabled because we don't want to show the BlockUI's overlay when a dialog is open since
//       a dialog already has some overlaying effect and the BlockUI's overlay would just make things look darker and
//       worse.

const compBlockUiEnabled = vue.computed<boolean>(() => {
  return (
    !electronUiEnabled.value ||
    initialisingOpencorMessageVisible.value ||
    loadingModelMessageVisible.value ||
    loadingExternalDataVisible.value ||
    opencorMessageVisible.value ||
    connectingToGitHub.value
  );
});

const compUiEnabled = vue.computed<boolean>(() => {
  return !compBlockUiEnabled.value && !isDialogActive.value && !userInputBlocked.value;
});

// Make our main menu and our contents inert while our UI is blocked, so that they cannot be reached using the keyboard
// (e.g., using Tab) since our BlockUI's overlay only blocks the mouse.
// Note #1: our blocking messages are not made inert since they must remain visible to assistive technologies (so that
//          they can get announced, see BlockingMessageComponent.vue), but they cannot be interacted with anyway. For
//          the same reason, our BlockUI is never marked as busy (see aria-busy in our template), since it contains our
//          blocking messages and assistive technologies may not announce the contents of a busy element.
// Note #2: a dialog may be shown while our UI is blocked, in which case our main menu and our contents are not inert
//          since a dialog may be rendered within our contents (see BaseDialog.vue) and the descendants of an inert
//          element cannot be interacted with. A dialog is modal, so it keeps the keyboard focus within itself anyway.
// Note #3: a dialog gets focused as soon as it is shown, i.e. before Vue would update the DOM, so we make our main menu
//          and our contents inert (or not) synchronously (and therefore not through our template).
// Note #4: an element that gets inert loses the keyboard focus, so we give it back to the element that had it before
//          our UI got blocked (if that element is still there and visible, and the keyboard focus hasn't gone somewhere
//          else in the meantime) once our UI is unblocked, unless a dialog is shown (since it then has the keyboard
//          focus). The keyboard focus may also have gone to a blocking message (i.e. to its Cancel button, see
//          BlockingMessageComponent.vue), which may not have been removed yet, so we take the keyboard focus from it.

let elementFocusedBeforeUiBlocked: HTMLElement | null = null;

const inertElements = (): HTMLElement[] => {
  return [mainMenuRef.value?.$el, contentsRef.value?.$el].filter((element): element is HTMLElement => {
    return element instanceof HTMLElement;
  });
};

const restoreFocusAfterUiUnblocked = async (element: HTMLElement): Promise<void> => {
  await vue.nextTick();

  const activeElement = document.activeElement;

  if (
    (!activeElement || activeElement === document.body || activeElement.closest('.blocking-message')) &&
    element.isConnected &&
    element.getClientRects().length > 0 &&
    !element.matches(':disabled')
  ) {
    element.focus();
  }
};

const updateInertElements = (): void => {
  const elements = inertElements();
  const inert = compBlockUiEnabled.value && !isDialogActive.value;

  if (inert) {
    const activeElement = document.activeElement;

    if (
      !elementFocusedBeforeUiBlocked &&
      activeElement instanceof HTMLElement &&
      elements.some((element: HTMLElement) => element.contains(activeElement))
    ) {
      elementFocusedBeforeUiBlocked = activeElement;
    }
  }

  for (const element of elements) {
    element.inert = inert;
  }

  if (!compBlockUiEnabled.value) {
    const element = elementFocusedBeforeUiBlocked;

    elementFocusedBeforeUiBlocked = null;

    if (element && !isDialogActive.value) {
      void restoreFocusAfterUiUnblocked(element);
    }
  }
};

vue.watch([compBlockUiEnabled, isDialogActive], updateInertElements, { flush: 'sync' });

vue.onMounted(updateInertElements);

// Enable/disable our main menu (in OpenCOR) whenever our UI gets enabled/disabled.
// Note: our main menu must not be usable while our UI is blocked (e.g., while a remote model is being loaded) or while
//       a dialog is open. Local files, however, don't block our UI while they are being opened, so a local file may get
//       closed while it is being opened as part of several files (see openFiles()), something that
//       ContentsComponent.openFile() handles.

vue.watch(
  compUiEnabled,
  (newCompUiEnabled: boolean) => {
    common.enableDisableMainMenu(newCompUiEnabled);
  },
  { immediate: true }
);

// Remove any leftover SafeBlockUIWidget masks when unblocking.
// Note: this is to ensure that we don't end up with leftover masks if the block event is emitted multiple times before
//       the unblock event is emitted, which can lead to multiple masks being created and not properly removed.

vue.watch(
  compBlockUiEnabled,
  (newCompBlockUiEnabled: boolean) => {
    if (!newCompBlockUiEnabled) {
      const safeBlockUi = safeBlockUiRef.value as unknown as InstanceType<typeof SafeBlockUIWidget> | null;

      if (!safeBlockUi) {
        return;
      }

      safeBlockUi.cleanupMasks();
    }
  },
  { immediate: true }
);

// Determine whether we are running the full Web app (i.e. not in isolation).

const isFullWebApp = vue.computed<boolean>(() => {
  return !electronApi && !props.omex;
});

// Determine whether the background should be visible.

const compBackgroundVisible = vue.computed<boolean>(() => {
  return (initialisingOpencorMessageVisible.value || loadingModelMessageVisible.value) && !!props.omex;
});

// Get the UID of our instance.

const crtInstance = vue.getCurrentInstance();
const crtInstanceUid = String(crtInstance?.uid);

// Get ready to render ourselves within our shadow root, i.e. inject our styles into it and restore the behaviour that
// code relying on the host document expects (see shadowCompat.ts).
// Note: our styles don't apply to our shadow host, which is in the host document, so we let a host application know
//       about our theme and whether we use its font through some data attributes on our shadow host (e.g., so that our
//       Web app can use our theme for its body, see index.html).

const host = vue.useHost();
const shadowRoot = vue.useShadowRoot();

useShadowStyles(shadowRoot);
useShadowCompat(host, shadowRoot);

// Set our theme.
// Note #1: the user can only change our theme if none was given to us and we are not running in isolation (i.e. if we
//          are running the desktop version of OpenCOR or the full Web app), in which case we use the theme from our
//          settings.
// Note #2: a host application may change our theme at any time (e.g., when the user switches it between light mode and
//          dark mode), hence we watch it.

const themeCanBeChanged = props.theme === undefined && !props.omex;
const theme = vueCommon.provideTheme();

theme.setTheme(props.theme);

if (themeCanBeChanged) {
  settings.onInitialised(() => {
    theme.setTheme(settings.general.theme);
  });
}

vue.watch(
  () => props.theme,
  (newTheme: OpenCORTheme | undefined) => {
    if (newTheme !== undefined) {
      theme.setTheme(newTheme);
    }
  }
);

vue.watchEffect(() => {
  if (host) {
    host.dataset.opencorTheme = theme.useDarkMode() ? 'dark' : 'light';
  }
});

// Let our styles know whether OpenCOR's Web app is installed on iOS and let a host application (i.e. OpenCOR's Web app,
// see index.html) know whether we show our main menu.
// Note: the "opencor-ios-installed-app" class is set on the host document before we get mounted (see
//       src/common/iosInstalledApp.ts and src/main.ts), but our styles cannot see it from within our shadow root, and
//       the host document cannot see our main menu, which is within our shadow root.

const iosInstalledApp = document.documentElement.classList.contains('opencor-ios-installed-app');

vue.watchEffect(() => {
  host?.toggleAttribute('data-opencor-main-menu', isFullWebApp.value && !compIssues.value.length);
});

// Use the font of our host application, if requested.
// Note: this only applies to our UI in general, not to our graphs, which always use their own font (see
//       GraphPanelWidget.vue), so that their layout doesn't depend on the font of a host application.

vue.watchEffect(() => {
  host?.toggleAttribute('data-opencor-host-font', !!props.hostFont);
});

// Provide our context to our components.

provideOpenCORContext({
  isActiveApp: compIsActiveApp,
  uiEnabled: compUiEnabled,
  simulationOnly: vue.computed<boolean>(() => {
    return !!props.omex;
  }),
  themeCanBeChanged
});

// Get ready to show toasts and provide a helper to show them that ensures that the proper group id is used and that the
// instance becomes active before the message is pushed.
// Note: the life of a toast depends on its severity and is handled by the toast itself (see ToastMessageWidget.vue), so
//       PrimeVue mustn't handle it.

const toast = useToast();
const toastId = vue.ref(`opencorToast${crtInstanceUid}`);

const addToast = (options: OpenCORToastMessageOptions) => {
  activateInstance();

  toast.add({ ...options, group: toastId.value, life: undefined });

  // Make sure that our new toast can be seen, should our toasts not all fit (see TOAST_PT).

  void vue.nextTick().then(() => {
    // Note: our toasts are in our shadow root (see ToastWidget.vue), so they cannot be found from the host document.

    const toastsElement = (shadowRoot ?? document).getElementById(toastId.value);

    toastsElement?.scrollTo({ top: toastsElement.scrollHeight });
  });
};

provideOpenCORToast(addToast);

// Let people know if our settings could not be saved, in which case they only apply until OpenCOR gets reloaded.
// Note #1: this is a warning rather than an error since our settings still apply.
// Note #2: our settings are shared by all our instances, but only the active one (i.e. the one in which our settings
//          were changed) reports the issue.

trackCleanup(
  settings.onSaveIssue((issue: string) => {
    if (compIsActiveApp.value) {
      addToast({
        severity: 'warn',
        summary: 'Cannot Save Settings',
        detail: `${issue} The settings will only apply until OpenCOR is reloaded.`
      });
    }
  })
);

// Our toasts are positioned within OpenCOR (rather than within the page), below our main menu (if any) so that they
// don't cover it, and shown/hidden without any animation, and their messages are rendered by ToastMessageWidget.vue,
// hence we remove the styling of PrimeVue's messages. Also, our toasts may not all fit within OpenCOR (e.g., if several
// files could not be opened), in which case they can be scrolled (and a new toast is scrolled into view, see
// addToast()), rather than go off the bottom of OpenCOR.
// Note: we must use a pt object (rather than some pt: attributes) since PrimeVue's Toast component only passes its pt
//       object to its messages.

// Note: our toasts are 0.75rem away from the edges of OpenCOR, which we achieve using some padding rather than some
//       offsets so that their shadow doesn't get clipped when they can be scrolled. That padding must, however, not
//       block the mouse, hence only our toasts handle pointer events, which means that a scrollbar couldn't be dragged,
//       so we don't show one (our toasts can still be scrolled using the mouse wheel, a trackpad, or the keyboard, and
//       a toast that is partly cut off shows that there are more of them).

// Note: these are styles that we set at run time, so they are not made suitable for our shadow root at build time (see
//       scripts/shadow.css.plugin.ts), hence we do it here (see toShadowValue()).

const TOAST_PT = {
  root: {
    style: {
      position: 'absolute',
      top: 'var(--main-menu-height, 0px)',
      right: '0',
      boxSizing: 'border-box',
      width: toShadowValue('min(25.5rem, 100%)'),
      maxHeight: 'calc(100% - var(--main-menu-height, 0px))',
      padding: toShadowValue('0.75rem 0.75rem 0.25rem'),
      overflowY: 'auto',
      overscrollBehavior: 'contain',
      scrollbarWidth: 'none',
      pointerEvents: 'none'
    }
  },
  message: {
    style: {
      margin: toShadowValue('0 0 0.5rem'),
      border: 'none',
      background: 'none',
      boxShadow: 'none',
      backdropFilter: 'none',
      pointerEvents: 'auto'
    }
  },
  transition: {
    css: false
  }
};

// Finish initialising OpenCOR.

let postInitialisationDone = false;

vue.watch(
  initialisation.done,
  async (newInitialisationDone: boolean) => {
    if (newInitialisationDone && !postInitialisationDone) {
      postInitialisationDone = true;

      // Now, we can hide the loading message (but after a long delay so that the user gets a chance to see that the
      // initialisation has reached 100%).

      await common.sleep(LONG_DELAY);

      // Let our main process know that we are ready, i.e. that we have registered our listeners and that we can now
      // open files, handle actions, etc.
      // Note #1: we don't do this if our initialisation failed since we wouldn't be able to open files, handle actions,
      //          etc. anyway.
      // Note #2: our main process may then ask us to open some files (e.g., the files to reopen or those passed on the
      //          command line). Its requests reach us before its reply and, for a remote file, our loading message is
      //          shown straight away. So, we wait for that reply before hiding our initialising message, so that our UI
      //          doesn't get briefly unblocked in between (and our main menu briefly enabled, see compUiEnabled).

      try {
        await electronApi?.rendererReady();
      } catch (error: unknown) {
        console.error(
          'OpenCOR: failed to let the main process know that the renderer is ready:',
          common.formatError(error)
        );
      }

      initialisingOpencorMessageVisible.value = false;

      // We are all done, so let's start checking for a newer version of OpenCOR, but only if we are running the Web app
      // and not in isolation mode (i.e. with an OMEX file) since in those cases we don't want to let the user know
      // about a newer version of OpenCOR.

      if (isFullWebApp.value) {
        version.startCheck();

        void startSession();
      }
    }
  },
  { immediate: true }
);

vue.watch(
  initialisation.failed,
  (newInitialisationFailed: boolean) => {
    if (newInitialisationFailed) {
      initialisingOpencorMessageVisible.value = false;
    }
  },
  { immediate: true }
);

/* TODO: enable once our GitHub integration is fully ready.
// Initialise Firebase.
// Note: we check whether a Firebase app is already initialised to avoid issues when hot-reloading during development
//       and/or using OpenCOR as a Vue component within another application that also uses Firebase.

if (firebaseConfig) {
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }
} else if (!props.omex) {
  const items = missingFirebaseKeys();
  const formatList = (items: string[]): string => {
    if (items.length === 1) {
      return `${items[0]}`;
    }

    if (items.length === 2) {
      return `${items[0]} and ${items[1]}`;
    }

    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  };

  console.warn(
    `OpenCOR: the Firebase configuration is missing. Please ensure that the following environment variables are set: ${formatList(items)}.`
  );
}

loadGitHubAccessToken();
*/

// Handle an external request, i.e. a request that comes from outside of our UI (e.g., a file opened from the file
// explorer, from another instance of OpenCOR, or through an opencor:// link).
// Note: a dialog is modal, so an external request must wait for all our dialogs to be closed. Otherwise, a file could,
//       for instance, get opened (and selected) while a dialog is open in the current file tab, hiding that dialog and
//       leaving our UI disabled. So, we queue our external requests and handle them, in order, once no dialog is open.
//       Also, an external request may open a dialog (e.g., opencor://openAboutDialog), so we wait for our UI to be
//       updated after handling an external request to know whether we can handle the next one.

const pendingExternalRequests: (() => void)[] = [];
let handlingPendingExternalRequests = false;

const handlePendingExternalRequests = async (): Promise<void> => {
  if (handlingPendingExternalRequests) {
    return;
  }

  handlingPendingExternalRequests = true;

  try {
    while (pendingExternalRequests.length && !isDialogActive.value) {
      pendingExternalRequests.shift()?.();

      await vue.nextTick();
    }
  } finally {
    handlingPendingExternalRequests = false;
  }
};

const handleExternalRequest = (externalRequest: () => void): void => {
  pendingExternalRequests.push(externalRequest);

  void handlePendingExternalRequests();
};

vue.watch(isDialogActive, (newIsDialogActive: boolean) => {
  if (!newIsDialogActive) {
    void handlePendingExternalRequests();
  }
});

// Handle an action.

trackCleanup(
  electronApi?.onAction((action: string) => {
    handleExternalRequest(() => {
      handleAction(action);
    });
  })
);

const handleAction = (action: string): void => {
  const isAction = (actionName: string, expectedActionName: string): boolean => {
    return actionName.localeCompare(expectedActionName, undefined, { sensitivity: 'base' }) === 0;
  };

  const index = action.indexOf('/');
  const actionName = index !== -1 ? action.substring(0, index) : action;
  const actionArguments = index !== -1 ? action.substring(index + 1) : '';

  if (isAction(actionName, 'openAboutDialog')) {
    onAboutMenu();
  } else if (isAction(actionName, 'openSettingsDialog')) {
    onSettingsMenu();
  } else {
    // Note #1: the file paths are separated by an encoded "|", which may be in upper or lower case. We don't decode the
    //          arguments first since the file paths may be URLs that contain other encoded characters, which must
    //          remain encoded. This means that a URL may itself contain an encoded "|" (e.g., in its query), so we only
    //          consider an encoded "|" to be a separator if it is followed by the start of a file path, i.e. a URL
    //          (with any scheme, in any case, so that a URL that we cannot open still gets reported as such), an
    //          absolute path, or a data URL (see zipDataFromDataUrl() in src/renderer/src/common/locCommon.ts). A
    //          relative path is not supported.
    // Note #2: unlike a URL, an absolute path has no reason to remain encoded, but it must be encoded if it contains a
    //          space or a non-ASCII character (e.g., "/Users/John%20Smith/model.cellml"), so we decode it, unless it
    //          contains a malformed percent-encoded sequence (e.g., "%E0"), in which case we keep it as it is.

    const isFilePathStart = (text: string): boolean => {
      return (
        /^[A-Za-z][A-Za-z\d+.-]*:\/\//.test(text) ||
        common.isAbsoluteFilePath(text) ||
        text.startsWith('data:') ||
        text.startsWith('#data:')
      );
    };

    const decodedFilePath = (filePath: string): string => {
      if (!common.isAbsoluteFilePath(filePath)) {
        return filePath;
      }

      try {
        return decodeURIComponent(filePath);
      } catch {
        return filePath;
      }
    };

    const filePaths: string[] = [];
    let filePathStart = 0;

    for (const separator of actionArguments.matchAll(/%7C/gi)) {
      const separatorEnd = separator.index + separator[0].length;

      if (isFilePathStart(actionArguments.substring(separatorEnd))) {
        filePaths.push(decodedFilePath(actionArguments.substring(filePathStart, separator.index)));

        filePathStart = separatorEnd;
      }
    }

    filePaths.push(decodedFilePath(actionArguments.substring(filePathStart)));

    if (
      (isAction(actionName, 'openFile') && filePaths.length === 1) ||
      (isAction(actionName, 'openFiles') && filePaths.length > 1)
    ) {
      void openFiles(filePaths);
    } else {
      addToast({
        severity: 'error',
        summary: 'Cannot Handle Action',
        detail: toastIssueDetail(`${FULL_URI_SCHEME}${action}`, 'The action is not supported.')
      });
    }
  }
};

// Enable/disable some menu items.
// Note: we let our main process know straight away whether we have files since our main menu may still reflect a
//       previous instance of our renderer (e.g., if we got reloaded while some files were open).

const hasFiles = vue.computed<boolean>(() => {
  return contentsRef.value?.hasFiles() ?? false;
});

vue.watch(
  hasFiles,
  (newHasFiles: boolean) => {
    electronApi?.enableDisableFileCloseAndCloseAllMenuItems(newHasFiles);
  },
  { immediate: true }
);

const hasSeveralFiles = vue.computed<boolean>(() => {
  return contentsRef.value?.hasSeveralFiles() ?? false;
});

vue.watch(
  hasSeveralFiles,
  (newHasSeveralFiles: boolean) => {
    electronApi?.enableDisableFileNextAndPreviousMenuItems(newHasSeveralFiles);
  },
  { immediate: true }
);

const canSave = vue.computed<boolean>(() => {
  return contentsRef.value?.canSaveCurrentFile() ?? false;
});

const canSaveAs = vue.computed<boolean>(() => {
  return contentsRef.value?.canSaveCurrentFileAs() ?? false;
});

vue.watch(
  [canSave, canSaveAs],
  ([newCanSave, newCanSaveAs]: [boolean, boolean]) => {
    electronApi?.enableDisableFileSaveAndSaveAsMenuItems(newCanSave, newCanSaveAs);
  },
  { immediate: true }
);

// Keep track of the files that have been modified, so that the user can be asked whether to save them before OpenCOR
// gets quit or before the Web page gets unloaded (see below).
// Note: we get recomputed whenever a file gets edited (e.g., for every pointer move while an object is being moved in
//       our CellDL Editor view), so we return our previous value if the files that have been modified haven't changed,
//       so that our main process doesn't get told about them (again) for nothing.

const modifiedFilePaths = vue.computed<string[]>((oldModifiedFilePaths?: string[]) => {
  const res = contentsRef.value?.modifiedFilePaths() ?? [];

  if (
    oldModifiedFilePaths?.length === res.length &&
    res.every((filePath, index) => filePath === oldModifiedFilePaths[index])
  ) {
    return oldModifiedFilePaths;
  }

  return res;
});

vue.watch(
  modifiedFilePaths,
  (newModifiedFilePaths: string[]) => {
    electronApi?.filesModified(newModifiedFilePaths);
  },
  { immediate: true }
);

// Ask the user whether to save the files that have been modified, except the given ones, which the user has already
// chosen not to save, and return the path of the files that are still modified (i.e. that the user chose not to save),
// or null if the user cancelled or a file that they wanted to save couldn't be saved, i.e. if we cannot proceed (see
// ContentsComponent.saveModifiedFiles()).

const saveModifiedFiles = async (title: string, leftUnsavedFilePaths?: string[]): Promise<string[] | null> => {
  return contentsRef.value ? contentsRef.value.saveModifiedFiles(title, leftUnsavedFilePaths) : [];
};

// Ask the user whether to save the files that have been modified before OpenCOR gets quit, and then let our main
// process quit OpenCOR, unless the user cancelled.
// Note #1: we let our main process know straight away that we have received its request, even if we are going to ignore
//          it, so that it doesn't consider us as not responding (see MainWindow.ts).
// Note #2: we ignore a request while we are already handling one (e.g., if the user tries to quit OpenCOR twice in a
//          row).

let confirmingClose = false;

trackCleanup(
  electronApi?.onConfirmClose(async () => {
    electronApi?.closeRequestReceived();

    if (confirmingClose) {
      return;
    }

    confirmingClose = true;

    try {
      if ((await saveModifiedFiles('Quit')) !== null) {
        userInputBlocked.value = true;

        electronApi?.closeConfirmed();
      }
    } finally {
      confirmingClose = false;
    }
  })
);

// Warn the user that leaving the Web page will lose the changes made to the files that have been modified.
// Note #1: in the case of Electron, our main process asks us to ask the user whether to save those files (see above),
//          so we only do this for OpenCOR's Web app. Also, preventing our Web page from being unloaded would prevent
//          OpenCOR from being quit (without the user being told why).
// Note #2: unlike our main process, a Web browser doesn't let us ask the user whether to save those files, only whether
//          to leave the Web page.
// Note #3: we don't warn the user about the files that they have chosen not to save when asked whether to reload
//          OpenCOR's Web app (see onReload()), but we do about any other file that has been modified.

let leftUnsavedFilePathsOnUnload: string[] = [];

const onBeforeUnload = (event: BeforeUnloadEvent): void => {
  if (modifiedFilePaths.value.some((filePath) => !leftUnsavedFilePathsOnUnload.includes(filePath))) {
    event.preventDefault();
  }
};

if (!electronApi) {
  window.addEventListener('beforeunload', onBeforeUnload);

  trackCleanup(() => {
    window.removeEventListener('beforeunload', onBeforeUnload);
  });
}

// Hide our focus ring when the user uses their pointing device, and show it again when they press a key (other than
// Escape or a modifier key), so that our focus ring is only shown when the keyboard is being used (see focusRing.ts).
// Similarly, hide our focus ring when the user presses Escape with nothing to close or dismiss (e.g., a menu, a
// popover, or a tooltip), so that whatever has the keyboard focus no longer looks focused.
// Note #1: we hide our focus ring rather than remove the keyboard focus (i.e. blur the focused element), since the
//          keyboard focus would otherwise go back to the top of the page (e.g., pressing Tab would then focus the first
//          focusable element of the page rather than the element after the one that had the keyboard focus), and screen
//          readers would lose their place.
// Note #2: Escape doesn't show our focus ring again, so that a dialog that was opened using the pointing device and
//          closed using Escape doesn't give the keyboard focus back to where it was with a focus ring.
// Note #3: we only handle Escape for our instance of OpenCOR, and only if it is active and its UI is enabled (i.e. our
//          UI is neither blocked nor showing a dialog, see compUiEnabled).
// Note #4: we listen to keys during the capture phase of our window, i.e. before PrimeVue components get them, since
//          some of them (e.g., a select) stop the propagation of Escape even when they have nothing to close.
// Note #5: a text entry (e.g., the input of an input widget or the range editor of a graph panel) and CellDL Editor may
//          use Escape themselves (e.g., to discard a value being edited or to cancel what the user is doing), so we
//          leave our focus ring alone if the keyboard focus is within one of them. A text entry also shows that it has
//          the keyboard focus, whether or not it has our focus ring (e.g., with a highlighted border).
// Note #6: an open element may have a fixed position (in which case its offsetParent is null), so we check whether it
//          is rendered using its client rects. A tooltip is also checked for its visibility since the tooltip of a
//          toolbar button is always rendered, but only visible when needed (see ToolbarButtonWidget.vue). Our listener
//          is added before those of our tooltips, so they are still shown when we check them.
// Note #7: our main menu handles Escape itself, so that it can return the keyboard focus to where it was before it got
//          it using its keyboard shortcut (see MainMenu.vue).

const focusRingHidden = vue.ref<boolean>(false);

const MODIFIER_KEYS = ['Alt', 'AltGraph', 'Control', 'Meta', 'Shift'];

const onEscapeKeyDown = (event: KeyboardEvent): void => {
  // Cancel the loading of remote models or external data, if any, as if their Cancel button had been pressed (see our
  // template).
  // Note: no dialog can normally be shown while remote models or external data are being loaded, but we make sure of it
  //       since Escape would then be for the dialog.

  if (
    (loadingModelMessageVisible.value || loadingExternalDataVisible.value) &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.isComposing &&
    compIsActiveApp.value &&
    !isDialogActive.value
  ) {
    event.preventDefault();

    if (loadingModelMessageVisible.value) {
      cancelRemoteModelLoads();
    }

    if (loadingExternalDataVisible.value) {
      cancelExternalDataLoads();
    }

    return;
  }

  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !compIsActiveApp.value ||
    !compUiEnabled.value
  ) {
    return;
  }

  const root = (safeBlockUiRef.value as unknown as { $el?: HTMLElement } | null)?.$el;
  const focusedElement = document.activeElement;

  if (
    !root ||
    !(focusedElement instanceof HTMLElement) ||
    !root.contains(focusedElement) ||
    !hasFocusRing(focusedElement) ||
    isTextEntry(focusedElement) ||
    focusedElement.closest('.celldl-editor-container') ||
    focusedElement.matches('.p-menubar-root-list') ||
    Array.from(root.querySelectorAll<HTMLElement>(ESCAPE_KEY_OVERLAYS)).some(
      (element) => element.getClientRects().length
    ) ||
    Array.from(root.querySelectorAll<HTMLElement>(ESCAPE_KEY_TOOLTIPS)).some(
      (element) => element.getClientRects().length && getComputedStyle(element).visibility === 'visible'
    )
  ) {
    return;
  }

  focusRingHidden.value = true;
};

const onKeyDown = (event: KeyboardEvent): void => {
  if (event.key === 'Escape') {
    onEscapeKeyDown(event);
  } else if (!MODIFIER_KEYS.includes(event.key)) {
    focusRingHidden.value = false;
  }
};

const onPointerDown = (): void => {
  focusRingHidden.value = true;
};

window.addEventListener('keydown', onKeyDown, { capture: true });
window.addEventListener('pointerdown', onPointerDown, { capture: true });

trackCleanup(() => {
  window.removeEventListener('keydown', onKeyDown, { capture: true });
  window.removeEventListener('pointerdown', onPointerDown, { capture: true });
});

// Auto update.

trackCleanup(
  electronApi?.onCheckForUpdates(() => {
    electronApi?.checkForUpdates(false);
  })
);

const updateErrorVisible = vue.ref<boolean>(false);
const updateErrorTitle = vue.ref<string>('');
const updateErrorIssue = vue.ref<string>('');

const onUpdateErrorDialogClose = (): void => {
  updateErrorVisible.value = false;
  updateDownloadProgressVisible.value = false;
};

// Note: our update available dialog is used by both OpenCOR (when our main process lets us know that an update is
//       available) and OpenCOR's Web app (when the user clicks on our main menu's "New version available" button, see
//       onUpdateAvailable() below). We keep track of the version to update to, so that it doesn't change while our
//       dialog is shown (e.g., if an even newer version of OpenCOR's Web app gets released in the meantime), which
//       means that it always matches the changes that our dialog lists.

const updateAvailableVisible = vue.ref<boolean>(false);
const updateDownloadProgressVisible = vue.ref<boolean>(false);
const updateVersion = vue.ref<string>('');
const updateDownloadPercent = vue.ref<number>(0);
const updateDownloadTransferred = vue.ref<number>(0);
const updateDownloadTotal = vue.ref<number>(0);
const updateInstalling = vue.ref<boolean>(false);

trackCleanup(
  electronApi?.onUpdateAvailable((version: string) => {
    updateAvailableVisible.value = true;
    updateVersion.value = version;
  })
);

const onDownloadAndInstall = (): void => {
  updateDownloadPercent.value = 0; // Just to be on the safe side.
  updateDownloadTransferred.value = 0;
  updateDownloadTotal.value = 0;
  updateInstalling.value = false;
  updateDownloadProgressVisible.value = true;
  updateAvailableVisible.value = false;

  electronApi?.downloadAndInstallUpdate();
};

// Cancel the download of an update.
// Note: our main process doesn't let us know about the cancellation (or about the update if it got fully downloaded in
//       the meantime, see cancelUpdateDownload() in MainWindow.ts), so we close our update download progress dialog
//       ourselves.

const onCancelUpdateDownload = (): void => {
  electronApi?.cancelUpdateDownload();

  updateDownloadProgressVisible.value = false;
};

trackCleanup(
  electronApi?.onUpdateDownloadError((issue: string) => {
    // Note: our update download progress dialog can't be closed by the user, so we must close it ourselves.

    updateDownloadProgressVisible.value = false;

    updateErrorTitle.value = 'Downloading Update';
    updateErrorIssue.value = `An error occurred while downloading the update (${common.escapeHtml(common.formatMessage(issue, false))}).`;
    updateErrorVisible.value = true;
  })
);

trackCleanup(
  electronApi?.onUpdateInstallError((issue: string) => {
    userInputBlocked.value = false;
    updateInstalling.value = false;
    updateDownloadProgressVisible.value = false;

    updateErrorTitle.value = 'Installing Update';
    updateErrorIssue.value = `An error occurred while installing the update (${common.escapeHtml(common.formatMessage(issue, false))}).`;
    updateErrorVisible.value = true;
  })
);

// Note: we show our update download progress dialog in case it is not already visible, i.e. if we have been reloaded
//       (e.g., after a crash) while an update was being downloaded or installed (see resendUpdateState() in
//       MainWindow.ts).

trackCleanup(
  electronApi?.onUpdateDownloadProgress((percent: number, transferred: number, total: number) => {
    updateDownloadPercent.value = percent;
    updateDownloadTransferred.value = transferred;
    updateDownloadTotal.value = total;
    updateDownloadProgressVisible.value = true;
  })
);

trackCleanup(
  electronApi?.onUpdateDownloaded(async () => {
    // Just to be on the safe side, since the last download progress we were told about may not be for 100%.

    updateDownloadPercent.value = 100;
    updateDownloadTransferred.value = updateDownloadTotal.value;

    // Installing the update restarts OpenCOR, so ask the user whether to save the files that have been modified first.
    // If the user cancels, then the update will be installed when OpenCOR gets quit (see autoInstallOnAppQuit in
    // electron-updater) or once the user has checked for updates again (see checkForUpdates() in MainWindow.ts), which
    // we let them know about (since our download progress dialog otherwise just disappears).

    if ((await saveModifiedFiles('Install Update')) !== null) {
      userInputBlocked.value = true;
      updateInstalling.value = true;

      if (!(await electronApi?.installUpdateAndRestart())) {
        userInputBlocked.value = false;
        updateInstalling.value = false;
        updateDownloadProgressVisible.value = false;
      }
    } else {
      updateDownloadProgressVisible.value = false;

      addToast({
        severity: 'info',
        summary: 'Update Postponed',
        detail: `${updateVersion.value ? `OpenCOR ${updateVersion.value}` : 'The update'} will be installed when OpenCOR is quit.`
      });
    }
  })
);

// Note: we are told that an update is being installed if we have been reloaded (e.g., after a crash) after having asked
//       for it to be installed (see resendUpdateState() in MainWindow.ts), in which case OpenCOR is about to be quit,
//       so we only need to show it (and block our UI), as when we ask for an update to be installed (see above).

trackCleanup(
  electronApi?.onUpdateInstalling(() => {
    updateDownloadPercent.value = 100;
    updateDownloadTransferred.value = updateDownloadTotal.value;
    userInputBlocked.value = true;
    updateInstalling.value = true;
    updateDownloadProgressVisible.value = true;
  })
);

const updateNotAvailableVisible = vue.ref<boolean>(false);

trackCleanup(
  electronApi?.onUpdateNotAvailable(() => {
    updateNotAvailableVisible.value = true;
  })
);

trackCleanup(
  electronApi?.onUpdateCheckError((issue: string) => {
    updateErrorTitle.value = 'Check for Updates';
    updateErrorIssue.value = `An error occurred while checking for updates (${common.escapeHtml(common.formatMessage(issue, false))}).`;
    updateErrorVisible.value = true;
  })
);

// Changelog dialog.

const changelogVisible = vue.ref<boolean>(false);

trackCleanup(
  electronApi?.onChangelog(() => {
    onChangelogMenu();
  })
);

const onChangelogMenu = (): void => {
  if (props.omex) {
    return;
  }

  changelogVisible.value = true;
};

// About dialog.

const aboutVisible = vue.ref<boolean>(false);

trackCleanup(
  electronApi?.onAbout(() => {
    onAboutMenu();
  })
);

const onAboutMenu = (): void => {
  if (props.omex) {
    return;
  }

  aboutVisible.value = true;
};

// Settings dialog.

const settingsVisible = vue.ref<boolean>(false);

trackCleanup(
  electronApi?.onSettings(() => {
    onSettingsMenu();
  })
);

const onSettingsMenu = (): void => {
  if (props.omex) {
    return;
  }

  settingsVisible.value = true;
};

// Update available dialog (for OpenCOR's Web app).
// Note: we fetch the changes for a newer version as soon as we know about it, so that our update available dialog can
//       list them straightaway (see fetchChangelog() in changelog.ts).

vue.watch(
  [version.updateAvailable, version.latestVersion],
  ([newUpdateAvailable, newLatestVersion]: [boolean, string]) => {
    if (newUpdateAvailable) {
      void changelog.fetchChangelog(newLatestVersion);
    }
  }
);

const onUpdateAvailable = () => {
  updateVersion.value = version.latestVersion.value;
  updateAvailableVisible.value = true;
};

// Reload OpenCOR's Web app, after having asked the user whether to save the files that have been modified, since
// reloading it would otherwise lose the changes made to them (see onBeforeUnload()).
// Note #1: we only let our update available dialog know that we are reloading once we actually are since, otherwise, it
//          would be stuck in its reloading state, should the user cancel.
// Note #2: forceReload() first refreshes our Web page in the HTTP cache, which may take a while, during which some
//          files may get edited. So, right before our Web page gets reloaded, we ask the user whether to save the files
//          that have been modified since, if any, and we don't reload if the user cancels.

const updateReloading = vue.ref<boolean>(false);

const onReload = async (): Promise<void> => {
  if (updateReloading.value) {
    return;
  }

  let leftUnsavedFilePaths = await saveModifiedFiles('Reload');

  if (leftUnsavedFilePaths === null) {
    return;
  }

  updateReloading.value = true;

  const reloading = await version.forceReload(async () => {
    leftUnsavedFilePaths = await saveModifiedFiles('Reload', leftUnsavedFilePaths ?? []);
    leftUnsavedFilePathsOnUnload = leftUnsavedFilePaths ?? [];

    return leftUnsavedFilePaths !== null;
  });

  if (!reloading) {
    updateReloading.value = false;
  }
};

// Open a file.

// The files that are being opened, keyed by their canonical path, each with a promise that gets resolved once the file
// has been opened (or not).

interface FileBeingOpened {
  promise: Promise<void>;
  resolve: () => void;
}

const filesBeingOpened = new Map<string, FileBeingOpened>();

const fileBeingOpened = (canonicalFilePath: string): void => {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((resolvePromise) => {
    resolve = resolvePromise;
  });

  filesBeingOpened.set(canonicalFilePath, { promise, resolve });
};

const fileNoLongerBeingOpened = (canonicalFilePath: string): void => {
  filesBeingOpened.get(canonicalFilePath)?.resolve();
  filesBeingOpened.delete(canonicalFilePath);
};

interface FileInfo {
  alreadyOpen: boolean;
  beingOpened?: Promise<void>;
  // Note: if the file is already being opened (i.e. it doesn't have a file tab yet), then a promise that gets resolved
  //       once the file has been opened (or not).
  file: locApi.File | null;
  filePath: string;
  canonicalFilePath: string;
  dataUrlContents?: Uint8Array;
  // Note: the contents of the file if it was opened using a data URL (undefined otherwise). We keep them because such a
  //       file only exists in memory, so they are what we need to reopen it once it has been closed (see
  //       addRecentFile()).
}

// A helper function to describe a file for which we don't (yet) have a file path.

const fileDescription = (fileFilePathOrFileContents: string | Uint8Array | File): string => {
  return typeof fileFilePathOrFileContents === 'string'
    ? fileFilePathOrFileContents
    : fileFilePathOrFileContents instanceof File
      ? fileFilePathOrFileContents.name
      : 'Unknown file';
};

// A helper function to report an issue with a file that couldn't be opened.

const reportFileIssue = (
  filePath: string,
  issueMessage: string,
  canonicalFilePath: string = '',
  toastShown: boolean = true,
  fileOpened: boolean = false
): void => {
  // Let our main process know about the issue first since it may be waiting for the file (e.g., if the file is being
  // reopened at startup, see MainWindow.fileOpenedOrNot()), so that it doesn't wait forever should reporting the issue
  // to the user fail.
  // Note #1: the canonical path of the file may not be known (e.g., if libOpenCOR couldn't determine it), in which case
  //          we use the path that was used to (try to) open the file.
  // Note #2: we don't show a toast if the issue is the result of something that people did (e.g., they cancelled the
  //          loading of a remote file), unless we are in simulation-only mode since our issues are then all that is
  //          shown.
  // Note #3: the file may have got opened before the issue occurred (e.g., if selecting it failed, see
  //          openFileInContents() and fileAlreadyOpen()), in which case our main process has already been told that it
  //          is open (see ContentsComponent.openFile() and fileAlreadyOpen()). So, we don't tell it otherwise since it
  //          would then stop letting us save the file (see canSaveFile() in src/main/MainWindow.ts) and forget it as a
  //          recent file, even though it is still open. Only our caller knows whether our main process has been told
  //          that the file is open, though. Indeed, the file may have a file tab that has nothing to do with the issue,
  //          in which case our main process must still be told about the issue.

  if (!fileOpened) {
    electronApi?.fileIssue(filePath, canonicalFilePath || filePath);
  }

  if (props.omex) {
    void vue.nextTick().then(() => {
      issues.value.push({ type: locApi.IssueType.ERROR, description: issueMessage });
    });
  } else if (toastShown) {
    // Note: a data URL can be very long and is meaningless to people, so we don't show it (the issue message says that
    //       it is a data URL anyway).

    addToast({
      severity: 'error',
      summary: 'Cannot Open File',
      detail: toastIssueDetail(
        filePath.startsWith('data:') || filePath.startsWith('#data:') ? undefined : filePath,
        issueMessage
      )
    });
  }

  emit('file', { type: 'issue', filePath, issues: [issueMessage] });
};

const processFile = async (
  fileFilePathOrFileContents: string | Uint8Array | File,
  dataUrlFileName: string = ''
): Promise<FileInfo | null> => {
  // Keep track of the signal that tells us whether the loading of remote models, including ours if we are one, has been
  // cancelled (see cancelRemoteModelLoads()).
  // Note: we do this before anything else since it is the remote models that were being loaded when the loading got
  //       cancelled that are to be cancelled, i.e. including us even if we haven't started loading our model yet.

  const remoteModelLoadsSignal = remoteModelLoadsAbortController.signal;

  // Check whether we were passed a ZIP-CellML data URL.
  // Note: we may also have been passed the contents of a file that was opened using a data URL and then closed, along
  //       with its name, so that it can be reopened under that name (see onReopenMenu() and electronApi.onOpenFile()).

  let omexDataUrlCounter: number = 0;

  const zipCellmlDataUriInfo = await locCommon.zipCellmlDataUrl(fileFilePathOrFileContents);

  if (zipCellmlDataUriInfo.res) {
    if (zipCellmlDataUriInfo.error) {
      reportFileIssue(fileDescription(fileFilePathOrFileContents), zipCellmlDataUriInfo.error);

      return null;
    }

    // Note: we only use the name of the CellML file, not its path within the ZIP file. Indeed, its path may contain
    //       path separators that JSZip doesn't resolve (e.g., "..\model.cellml"), in which case the canonical path of
    //       our CellML file could end up without its prefix (e.g., "model.cellml" rather than "CellML #1/model.cellml"
    //       on Windows), i.e. it wouldn't be recognised as a data URL file anymore (see common.isDataUrlFileName()).

    const zipCellmlFileName = zipCellmlDataUriInfo.fileName as string;

    dataUrlFileName = `${common.CELLML_PREFIX}${common.nextCellmlDataUrlNumber()}/${common.fileName(zipCellmlFileName) || zipCellmlFileName}`;
    fileFilePathOrFileContents = zipCellmlDataUriInfo.data as Uint8Array;
  } else {
    // Check whether we were passed an OMEX file data URL.

    const omexDataUriInfo = locCommon.omexDataUrl(fileFilePathOrFileContents);

    if (omexDataUriInfo.res) {
      if (omexDataUriInfo.error) {
        reportFileIssue(fileDescription(fileFilePathOrFileContents), omexDataUriInfo.error);

        return null;
      }

      omexDataUrlCounter = common.nextOmexDataUrlNumber();
      fileFilePathOrFileContents = omexDataUriInfo.data as Uint8Array;
    }
  }

  // Give a made-up name to a file that, in OpenCOR, was dropped but has no path (see common.DROPPED_FILE_PREFIX),
  // unless it is being reopened, in which case we were given the name it was opened under (see
  // electronApi.onOpenFile()).
  // Note: such a file is otherwise only known by its name, so two different files with the same name would be mistaken
  //       for one another (i.e. the second one would not get opened and only one of them could be reopened).

  if (
    !dataUrlFileName &&
    electronApi &&
    fileFilePathOrFileContents instanceof File &&
    !electronApi.filePath(fileFilePathOrFileContents)
  ) {
    dataUrlFileName = `${common.DROPPED_FILE_PREFIX}${common.nextDroppedFileNumber()}/${fileFilePathOrFileContents.name}`;
  }

  // Use the path of a file in a folder to which the user has granted access, if any (see setFileHandle()).

  if (!dataUrlFileName && fileFilePathOrFileContents instanceof File) {
    dataUrlFileName = folderFilePaths.get(fileFilePathOrFileContents) ?? '';
  }

  // Check whether the file is already open or being opened and if so then select it.
  // Note #1: a file may be opened more than once at the same time (e.g., by dropping the same file twice or by
  //          selecting the same sample file twice). Since a file is only considered open once it has a file tab, we
  //          also need to keep track of the files that are being opened, so that we don't end up with several file tabs
  //          for the same file (and, with the C++ version of libOpenCOR, several File objects sharing, and therefore
  //          releasing, the same native file). Also, a file may be referred to using different paths (e.g., through a
  //          symbolic link), hence we keep track of the canonical path of the files that are being opened (our contents
  //          component does the same for the files that are open, see ContentsComponent.findFileTab()). This doesn't
  //          apply to a dropped file that has no path, though. Indeed, it is given a new made-up name each time it is
  //          dropped (see above), since we cannot tell whether two such files are the same file (each drop gives us a
  //          new File object), so dropping it twice results in two file tabs.
  // Note #2: this may fail (e.g., if the file path cannot be determined), in which case we report the issue so that the
  //          user knows about it and our main process doesn't wait for the file forever (e.g., if the file is being
  //          reopened at startup, see MainWindow.fileOpenedOrNot()).

  let filePath = '';
  let canonicalFilePath = '';
  let fileIsOpen = false;

  try {
    filePath = locCommon.filePath(fileFilePathOrFileContents, dataUrlFileName, omexDataUrlCounter);
    canonicalFilePath = locApi.fileManager.canonicalPath(filePath);
    fileIsOpen = contentsRef.value?.hasFile(filePath) ?? false;
  } catch (error: unknown) {
    reportFileIssue(
      filePath || fileDescription(fileFilePathOrFileContents),
      common.formatMessage(common.formatError(error))
    );

    return null;
  }

  const beingOpened = fileIsOpen ? undefined : filesBeingOpened.get(canonicalFilePath)?.promise;

  if (fileIsOpen || beingOpened) {
    return {
      alreadyOpen: true,
      beingOpened,
      file: null,
      filePath,
      canonicalFilePath
    };
  }

  fileBeingOpened(canonicalFilePath);

  // Retrieve a locApi.File object for the given file or file path.

  const isRemoteFilePath = common.isUrl(filePath);

  if (isRemoteFilePath) {
    ++remoteModelLoadsCount.value;

    loadingModelMessageVisible.value = true;
  }

  let file: locApi.File | null = null;
  let fileToBeOpened = false;

  try {
    file = await locCommon.file(
      fileFilePathOrFileContents,
      dataUrlFileName,
      omexDataUrlCounter,
      isRemoteFilePath ? remoteModelLoadsSignal : undefined
    );

    // Make sure that the loading of our model hasn't been cancelled while it was being loaded (in which case, our file
    // gets released below).

    if (isRemoteFilePath) {
      remoteModelLoadsSignal.throwIfAborted();
    }

    // Note: to retrieve the type of the file may fail (e.g., if libOpenCOR throws an exception), in which case we must
    //       release the file since nothing else would (see the catch block below).

    const fileType = file.type();

    if (
      fileType === locApi.FileType.IRRETRIEVABLE_FILE ||
      (props.omex && fileType !== locApi.FileType.COMBINE_ARCHIVE)
    ) {
      reportFileIssue(
        filePath,
        fileType === locApi.FileType.IRRETRIEVABLE_FILE
          ? 'The file could not be retrieved.'
          : 'Only OMEX files are supported.',
        canonicalFilePath
      );

      file.release();

      return null;
    }

    fileToBeOpened = true;

    return {
      alreadyOpen: false,
      file,
      filePath,
      canonicalFilePath,
      dataUrlContents:
        (dataUrlFileName || omexDataUrlCounter) && fileFilePathOrFileContents instanceof Uint8Array
          ? fileFilePathOrFileContents
          : undefined
    };
  } catch (error: unknown) {
    try {
      file?.release();
    } catch (error: unknown) {
      console.warn(`OpenCOR: failed to release file (${filePath}):`, common.formatError(error));
    }

    // Note: if the loading of our model was cancelled, then people know about it, so we don't show a toast (see
    //       reportFileIssue()).

    const loadingCancelled = isRemoteFilePath && remoteModelLoadsSignal.aborted;

    reportFileIssue(
      filePath,
      loadingCancelled ? 'The loading of the file was cancelled.' : common.formatMessage(common.formatError(error)),
      canonicalFilePath,
      !loadingCancelled
    );

    return null;
  } finally {
    // The file is no longer being opened, unless it is to be opened, in which case openFileInContents() will take care
    // of it.
    // Note: we do this here so that it gets done whatever happens (e.g., if reporting an issue fails). Otherwise, the
    //       file would be considered as being opened forever, i.e. it could never be opened again, and our main process
    //       might wait for it forever (see fileAlreadyOpen()).

    if (!fileToBeOpened) {
      fileNoLongerBeingOpened(canonicalFilePath);
    }

    if (isRemoteFilePath) {
      --remoteModelLoadsCount.value;

      loadingModelMessageVisible.value = remoteModelLoadsCount.value > 0;
    }
  }
};

const openFileInContents = async (
  file: locApi.File,
  canonicalFilePath: string,
  wait: boolean = false,
  fileHandle?: FileSystemFileHandle
): Promise<void> => {
  // Open the given file in our contents component or release it if we can't (e.g., we got unmounted in the meantime).
  // Note #1: to open a file may fail (e.g., if libOpenCOR throws an exception), in which case we report the issue and
  //          release the file, unless it got opened (i.e. it has a file tab), in which case it is now managed by our
  //          contents component. Either way, the issue doesn't stop other files from being opened.
  // Note #2: either way, the file is no longer being opened once we are done (see processFile()).

  const filePath = file.path();

  try {
    if (!contentsRef.value) {
      file.release();

      return;
    }

    await contentsRef.value.openFile(file, wait, fileHandle);
  } catch (error: unknown) {
    // Note: if the file has a file tab, then it is the one that we have just added and our main process has been told
    //       that the file is open (see ContentsComponent.openFile()). Indeed, the file wasn't open before (see
    //       processFile()) and it couldn't have been opened in the meantime since it was being opened.

    const fileOpened = contentsRef.value?.hasFile(filePath) ?? false;

    if (!fileOpened) {
      file.release();
    }

    reportFileIssue(filePath, common.formatMessage(common.formatError(error)), canonicalFilePath, true, fileOpened);
  } finally {
    fileNoLongerBeingOpened(canonicalFilePath);
  }
};

const fileAlreadyOpen = async (fileInfo: FileInfo, wait: boolean = false): Promise<void> => {
  // Let our main process know whether the file is open since it may be waiting for it (e.g., if the file is being
  // reopened at startup, see MainWindow.fileOpenedOrNot()), and select it.
  // Note: if the file is being opened, then we can only let our main process know once it has been opened (or not), in
  //       which case it will also have been selected (see ContentsComponent.openFile()). However, we must not wait for
  //       that here since we may be called from openFiles() and the file may be opened after us in its chain, in which
  //       case we would wait forever.

  const beingOpened = fileInfo.beingOpened;

  if (beingOpened) {
    void beingOpened.then(() => {
      if (contentsRef.value?.hasFile(fileInfo.filePath)) {
        electronApi?.fileOpened(fileInfo.filePath, fileInfo.canonicalFilePath);
      } else {
        electronApi?.fileIssue(fileInfo.filePath, fileInfo.canonicalFilePath);
      }
    });

    return;
  }

  electronApi?.fileOpened(fileInfo.filePath, fileInfo.canonicalFilePath);

  await contentsRef.value?.selectFile(fileInfo.filePath, wait);
};

const openProcessedFile = async (
  fileFilePathOrFileContents: string | Uint8Array | File,
  fileInfoPromise: Promise<FileInfo | null>,
  wait: boolean
): Promise<void> => {
  // Open the given processed file (see processFile()) or select it if it is already open.
  // Note: we never reject. Indeed, processFile() and the functions we call report the issues that they come across, but
  //       should something unexpected go wrong, then we still need to report it so that the user knows about it, our
  //       main process doesn't wait for the file forever (e.g., if the file is being reopened at startup, see
  //       MainWindow.fileOpenedOrNot()), and the next files can still be opened (see openFiles()).

  let fileInfo: FileInfo | null = null;

  try {
    fileInfo = await fileInfoPromise;

    if (!fileInfo) {
      return;
    }

    if (fileInfo.alreadyOpen) {
      await fileAlreadyOpen(fileInfo, wait);

      return;
    }

    if (fileInfo.file) {
      const fileHandle =
        fileFilePathOrFileContents instanceof File ? fileHandles.get(fileFilePathOrFileContents) : undefined;

      await openFileInContents(fileInfo.file, fileInfo.canonicalFilePath, wait, fileHandle);

      if (fileHandle && contentsRef.value?.hasFile(fileInfo.filePath)) {
        void offerFolderAccess(fileInfo.file, fileInfo.filePath, fileHandle);
      }

      const source =
        fileInfo.dataUrlContents ??
        (fileFilePathOrFileContents instanceof File ? fileFilePathOrFileContents : undefined);

      if (source && contentsRef.value?.hasFile(fileInfo.filePath)) {
        openedFiles.set(fileInfo.filePath, source);
      }
    }
  } catch (error: unknown) {
    console.error('OpenCOR: an unexpected error occurred while opening a file:', common.formatError(error));

    // Note: if the file has a file tab, then our main process has been told that the file is open, be it by
    //       fileAlreadyOpen() (before selecting it) or by ContentsComponent.openFile().

    reportFileIssue(
      fileInfo?.filePath || fileDescription(fileFilePathOrFileContents),
      common.formatMessage(common.formatError(error)),
      fileInfo?.canonicalFilePath,
      true,
      !!fileInfo && (contentsRef.value?.hasFile(fileInfo.filePath) ?? false)
    );
  }
};

const openFile = (fileFilePathOrFileContents: string | Uint8Array | File, dataUrlFileName: string = ''): void => {
  void openProcessedFile(fileFilePathOrFileContents, processFile(fileFilePathOrFileContents, dataUrlFileName), false);
};

const openFiles = async (filesFilePathsOrFileContents: (string | Uint8Array | File)[]): Promise<void> => {
  // Retrieve the files that are in the folders to which the user has granted access, if any (see folderFile()).
  // Note: we are not called in response to a user activation (e.g., we may be called at startup to handle an action),
  //       so we don't ask the user for permission to read those folders.

  const filesToOpen: (string | Uint8Array | File)[] = [];

  for (const fileFilePathOrFileContents of filesFilePathsOrFileContents) {
    if (isFolderFilePath(fileFilePathOrFileContents)) {
      const file = await folderFile(fileFilePathOrFileContents, false);

      if (file) {
        filesToOpen.push(file);
      }
    } else {
      filesToOpen.push(fileFilePathOrFileContents);
    }
  }

  // Start processing all files in parallel but open their tabs in the original order, and resolve once they have all
  // been opened (or not).
  // Note: openProcessedFile() never rejects, so an issue with a file doesn't prevent the next files from being opened
  //       (and therefore from no longer being considered as being opened, see processFile()).

  const processedFiles = filesToOpen.map((fileFilePathOrFileContents) => {
    return {
      fileFilePathOrFileContents,
      fileInfoPromise: processFile(fileFilePathOrFileContents)
    };
  });

  return processedFiles.reduce(async (previousFilesOpened, processedFile) => {
    await previousFilesOpened;

    await openProcessedFile(processedFile.fileFilePathOrFileContents, processedFile.fileInfoPromise, true);
  }, Promise.resolve());
};

// Open file(s) dialog.

const onChange = (event: Event): void => {
  // Open the selected file(s).

  const input = event.target as HTMLInputElement;

  if (input.files) {
    void openFiles(Array.from(input.files));
  }

  // Reset the input.
  // Note: this is needed to ensure that selecting the same file(s) again will trigger the change event.

  input.value = '';
};

// Drag and drop.
// Note #1: once our drop zone is shown, it covers the whole of OpenCOR (including any overlay that is open) and its
//          contents ignore pointer events (see DragNDropComponent.vue), so it is normally the only target of our drag
//          events. This means that we normally know that the files being dragged have left OpenCOR (or that the drag
//          has been cancelled) as soon as our drop zone gets left, without having to keep track of the (nested)
//          elements that are being entered and left.
// Note #2: if the files being dragged leave OpenCOR straight after our drop zone has been shown (e.g., if they are
//          quickly dragged across a corner of OpenCOR), then it is the element that was entered (rather than our drop
//          zone) that gets left, meaning that our drop zone would remain shown (and block the mouse). So, we also hide
//          our drop zone if we haven't been told for a while that files are still being dragged over us (a dragover
//          event is normally fired every 350 ms ± 200 ms while files are being dragged over us, even if they are not
//          moved).
// Note #3: some browsers only fire a dragover event when the files being dragged are moved (e.g., Chromium on Linux),
//          in which case our drop zone gets hidden if the files are held still for a while. So, we show our drop zone
//          again as soon as the files are moved again, and we still open the files if they are dropped while our drop
//          zone is hidden (as long as they could have been dropped onto our drop zone, see canDropFiles()).

const DRAG_OVER_TIMEOUT = 1000;

const dragAndDropVisible = vue.ref<boolean>(false);
const dragAndDropFileCount = vue.ref<number>(0);
let dragOverTimer: number | undefined;

const restartDragOverTimer = (): void => {
  window.clearTimeout(dragOverTimer);

  dragOverTimer = window.setTimeout(() => {
    dragOverTimer = undefined;

    dragAndDropVisible.value = false;
  }, DRAG_OVER_TIMEOUT);
};

vue.watch(dragAndDropVisible, (visible: boolean) => {
  if (!visible) {
    window.clearTimeout(dragOverTimer);

    dragOverTimer = undefined;
  }
});

trackCleanup(() => {
  window.clearTimeout(dragOverTimer);
});

// Hide our drop zone if our UI gets disabled while files are being dragged (e.g., if a dialog gets opened), so that
// they don't get opened if they are then dropped.

vue.watch(compUiEnabled, (uiEnabled: boolean) => {
  if (!uiEnabled) {
    dragAndDropVisible.value = false;
  }
});

// Whether the files being dragged can be dropped onto us, i.e. whether our UI is enabled and it is an external (file)
// drag rather than an internal one (e.g., a tab reorder drag).

const canDropFiles = (event: DragEvent): boolean => {
  return compUiEnabled.value && !props.omex && !!event.dataTransfer?.types.includes('Files');
};

// Show our drop zone, keeping track of the number of files being dragged, if known (see DragNDropComponent.vue).

const showDropZone = (event: DragEvent): void => {
  dragAndDropFileCount.value = Array.from(event.dataTransfer?.items ?? []).filter(
    (item) => item.kind === 'file'
  ).length;
  dragAndDropVisible.value = true;

  restartDragOverTimer();
};

const onDragEnter = (event: DragEvent): void => {
  if (!dragAndDropVisible.value && canDropFiles(event)) {
    showDropZone(event);
  }
};

const onDragOver = (event: DragEvent): void => {
  event.preventDefault();

  // Show our drop zone again if it got hidden while files are still being dragged over us (see Note #3 above).

  if (!dragAndDropVisible.value && canDropFiles(event)) {
    showDropZone(event);
  }

  // Let the user know whether the files being dragged would get opened if they were to be dropped, i.e. whether we are
  // showing our drop zone (we are not if our UI is disabled, for instance).

  if (event.dataTransfer?.types.includes('Files')) {
    event.dataTransfer.dropEffect = dragAndDropVisible.value ? 'copy' : 'none';
  }

  // Our files are still being dragged over us, so make sure that our drop zone doesn't get hidden (see Note #2 above).

  if (dragAndDropVisible.value) {
    restartDragOverTimer();
  }
};

// Retrieve the file handle of a dropped file, if possible, so that the file can be saved where it is (see
// ContentsComponent.saveFile()).
// Note #1: this is only needed for OpenCOR's Web app since OpenCOR knows where a dropped file is (see
//          electronApi.filePath()).
// Note #2: DataTransferItem.getAsFileSystemHandle() is part of the File System Access API, which is only supported by
//          Chromium-based Web browsers, and it may return the handle of a directory.

interface DataTransferItemWithFileSystemHandle {
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
}

const fileHandles = new WeakMap<File, FileSystemFileHandle>();

// Keep track of the file handle of the given file and, if the file is in a folder to which the user has granted access,
// of its path in that folder (see webAppFolders.folderFilePath()), which is the path under which it gets opened (see
// processFile()), so that its references (e.g., its imports, if it is a CellML file) can be resolved.

const folderFilePaths = new WeakMap<File, string>();

const setFileHandle = async (file: File, fileHandle: FileSystemFileHandle): Promise<void> => {
  fileHandles.set(file, fileHandle);

  const folderFilePath = await webAppFolders.folderFilePath(fileHandle);

  if (folderFilePath) {
    folderFilePaths.set(file, folderFilePath);
  }
};

// Retrieve the file at the given path in the folders to which the user has granted access (e.g., "/models/model.omex",
// see webAppFolders.ts), along with its file handle, so that it can be saved in place (see setFileHandle()), or report
// an issue and return null if it cannot be retrieved.
// Note: we can only ask the user for permission to read the folder in response to a user activation (e.g., a click, see
//       webAppFolders.fileHandle()).

const folderFile = async (filePath: string, requestPermission: boolean): Promise<File | null> => {
  const fileHandle = await webAppFolders.fileHandle(filePath, requestPermission);

  if (!fileHandle) {
    reportFileIssue(
      filePath,
      'The file could not be accessed. Make sure that it is in a folder to which access has been granted (using "Grant Access..." in the "Folder Access" submenu of the File menu).'
    );

    return null;
  }

  try {
    const file = await fileHandle.getFile();

    await setFileHandle(file, fileHandle);

    return file;
  } catch (error: unknown) {
    reportFileIssue(filePath, common.formatMessage(common.formatError(error)));

    return null;
  }
};

// Offer to give access to the folder that contains the files referenced by the given local file (e.g., the files
// imported by a CellML file) if some of them could not be read, and to reopen the file once access has been given, so
// that its references get resolved (see locCommon.file()).
// Note #1: the file may be in one of our folders but we may no longer have permission to read it (e.g., after the Web
//          browser has been restarted), in which case we offer to allow access to that folder again. Otherwise, we
//          offer to grant access to a folder (e.g., the folder that contains the file or one of its parent folders).
// Note #2: asking the user for access requires a user activation (e.g., a click, see webAppFolders.ts), hence we do it
//          from the button of a toast.
// Note #3: reopening the file means closing it (which asks the user whether to save it first, if it has been modified)
//          and opening it again, possibly under another path (see setFileHandle()).
// Note #4: the file may be in one of our folders, which we have permission to read, and the files that it references
//          may all be in that folder too, in which case they simply don't exist, so there is nothing to offer (and
//          libOpenCOR reports them as issues of the file anyway).

const offerFolderAccess = async (
  file: locApi.File,
  filePath: string,
  fileHandle: FileSystemFileHandle
): Promise<void> => {
  if (!webAppFolders.hasDirectoryPicker()) {
    return;
  }

  const localReferences = file.unresolvedReferences().filter((reference: string) => !common.isUrl(reference));

  if (!localReferences.length) {
    return;
  }

  const folder = await webAppFolders.fileFolder(fileHandle);
  const folderToAllow = folder && !(await common.hasFilePermission(folder.handle, 'read', false)) ? folder : null;

  if (
    folder &&
    !folderToAllow &&
    localReferences.every((reference: string) => webAppFolders.isFolderPath(reference, folder))
  ) {
    return;
  }

  const giveAccessAndReopen = async (): Promise<void> => {
    let folderGiven: webAppFolders.WebAppFolder | null;

    try {
      folderGiven = folderToAllow
        ? (await common.hasFilePermission(folderToAllow.handle, 'read'))
          ? folderToAllow
          : null
        : await webAppFolders.grantFolderAccess();
    } catch (error: unknown) {
      console.warn('OpenCOR: failed to give access to a folder:', common.formatError(error));

      return;
    }

    if (!folderGiven || !contentsRef.value?.hasFile(filePath)) {
      return;
    }

    // Reopening the file only helps if the folder to which access was given contains it, since the references of the
    // file are resolved relative to its path in that folder. So, if that is not the case, then we let the user know
    // rather than reopen the file (access to that folder is, however, kept since the user granted it).

    if (!(await webAppFolders.folderHasFile(folderGiven, fileHandle))) {
      addToast({
        severity: 'warn',
        summary: 'Missing Referenced Files',
        detail: toastIssueDetail(
          filePath,
          `Access was granted to the "${folderGiven.handle.name}" folder, but it doesn't contain this file, so the files that it references still cannot be read. Grant access to a folder that contains both this file and the files that it references.`
        )
      });

      return;
    }

    if (!(await contentsRef.value?.closeFile(filePath))) {
      return;
    }

    await openFileHandles([fileHandle]);

    // Closing the file added it to our recent files under its old path, so remove it from there if the file got
    // reopened under another path (see Note #3 above), since it would otherwise be listed twice.

    const newFilePath = await webAppFolders.folderFilePath(fileHandle);

    if (newFilePath && newFilePath !== filePath && contentsRef.value?.hasFile(newFilePath)) {
      removeRecentFile(filePath);
    }
  };

  addToast({
    severity: 'warn',
    summary: 'Missing Referenced Files',
    detail: toastIssueDetail(
      filePath,
      folderToAllow
        ? `Some of the files that it references could not be read. Allow access to the "${folderToAllow.handle.name}" folder to read them.`
        : 'Some of the files that it references could not be read. Grant access to a folder that contains both this file and the files that it references to read them.'
    ),
    action: {
      label: folderToAllow ? 'Allow Access' : 'Grant Folder Access...',
      callback: () => {
        void giveAccessAndReopen();
      }
    }
  });
};

// Determine whether the given file path is that of a file in the folders to which the user has granted access, i.e. an
// absolute file path in OpenCOR's Web app (see webAppFolders.folderFilePath()).
// Note: we only keep track of our folders when using the whole of OpenCOR's Web app (see loadFolders()), so a file path
//       cannot be that of a file in our folders otherwise (e.g., when OpenCOR is used as a library with an OMEX file).

const isFolderFilePath = (
  fileFilePathOrFileContents: string | Uint8Array | File
): fileFilePathOrFileContents is string => {
  return (
    isFullWebApp.value &&
    typeof fileFilePathOrFileContents === 'string' &&
    common.isAbsoluteFilePath(fileFilePathOrFileContents)
  );
};

const droppedFileHandle = (item: DataTransferItem): Promise<FileSystemFileHandle | null> => {
  const getAsFileSystemHandle = (item as unknown as DataTransferItemWithFileSystemHandle).getAsFileSystemHandle;

  if (electronApi || !getAsFileSystemHandle) {
    return Promise.resolve(null);
  }

  return getAsFileSystemHandle
    .call(item)
    .then((fileHandle) => {
      return fileHandle?.kind === 'file' ? (fileHandle as FileSystemFileHandle) : null;
    })
    .catch(() => {
      return null;
    });
};

const onDrop = async (event: DragEvent): Promise<void> => {
  // Open the dropped files if our drop zone is shown or if it got hidden while the files were held still (see Note #3
  // above).

  if (!dragAndDropVisible.value && !canDropFiles(event)) {
    return;
  }

  dragAndDropVisible.value = false;

  // Retrieve the dropped files and their file handle.
  // Note: this must be done before we await anything since the dropped items can only be accessed while the drop event
  //       is being handled.

  const droppedFiles = Array.from(event.dataTransfer?.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => {
      return {
        file: item.getAsFile(),
        fileHandle: droppedFileHandle(item)
      };
    });
  const files: File[] = [];

  for (const droppedFile of droppedFiles) {
    if (droppedFile.file) {
      const fileHandle = await droppedFile.fileHandle;

      if (fileHandle) {
        await setFileHandle(droppedFile.file, fileHandle);
      }

      files.push(droppedFile.file);
    }
  }

  void openFiles(files);
};

// Open.

trackCleanup(
  electronApi?.onOpenFile((filePath: string) => {
    handleExternalRequest(() => {
      // Note: our main process may ask us to reopen a file that only existed in memory (through its File|Reopen menu),
      //       in which case we reopen it using the contents that we kept for it (see addRecentFile()).

      const closedInMemoryFile = closedInMemoryFiles.get(filePath);

      if (closedInMemoryFile) {
        closedInMemoryFiles.delete(filePath);

        openFile(closedInMemoryFile.contents, closedInMemoryFile.filePath);
      } else {
        openFile(filePath);
      }
    });
  })
);

// Canonicalise some recent file paths for our main process.
// Note: our main process can't canonicalise a file path itself (only libOpenCOR can), so it asks us to do it for the
//       recent file paths that it couldn't get from us (see MainWindow.onRenderProcessGone()). A file path that can't
//       be canonicalised is left as it is.

trackCleanup(
  electronApi?.onCanonicaliseRecentFilePaths((filePaths: string[]) => {
    for (const filePath of filePaths) {
      try {
        const canonicalFilePath = locApi.fileManager.canonicalPath(filePath);

        if (canonicalFilePath !== filePath) {
          electronApi?.recentFilePathCanonicalised(filePath, canonicalFilePath);
        }
      } catch (error: unknown) {
        console.warn(`OpenCOR: failed to canonicalise a recent file path (${filePath}):`, common.formatError(error));
      }
    }
  })
);

const onOpenMenu = async (): Promise<void> => {
  if (props.omex) {
    return;
  }

  // Use the open file picker, if available, so that we get the handle of the selected file(s), otherwise fall back to
  // our input element of type file.
  // Note #1: the open file picker may fail (e.g., if OpenCOR's Web app is embedded in a cross-origin iframe), in which
  //          case we also fall back to our input element of type file.
  // Note #2: our input element of type file may not get to show its dialog if the open file picker failed after having
  //          consumed the user activation, but there is nothing that we can do about it.

  const showOpenFilePicker = (window as unknown as common.WindowWithOpenFilePicker).showOpenFilePicker;

  if (!electronApi && showOpenFilePicker) {
    let selectedFileHandles: FileSystemFileHandle[];

    try {
      selectedFileHandles = await showOpenFilePicker.call(window, { multiple: true });
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      console.warn('OpenCOR: failed to show the open file picker:', common.formatError(error));

      filesRef.value?.click();

      return;
    }

    void openFileHandles(selectedFileHandles);

    return;
  }

  filesRef.value?.click();
};

// Open the files with the given file handles, keeping track of their file handle so that they can be saved where they
// are.

const openFileHandles = async (fileHandlesToOpen: FileSystemFileHandle[]): Promise<void> => {
  const files: File[] = [];

  for (const fileHandle of fileHandlesToOpen) {
    try {
      const file = await fileHandle.getFile();

      await setFileHandle(file, fileHandle);

      files.push(file);
    } catch (error: unknown) {
      reportFileIssue(fileHandle.name, common.formatMessage(common.formatError(error)));
    }
  }

  await openFiles(files);
};

// Open action, i.e. from our background (see BackgroundComponent.vue).
// Note: OpenCOR shows its native open dialog (which allows it to keep track of the files that are opened), while
//       OpenCOR's Web app does the same as when using our main menu.

const onOpenAction = (): void => {
  if (electronApi) {
    electronApi.showOpenDialog();
  } else {
    void onOpenMenu();
  }
};

// Open location.

const openLocationVisible = vue.ref<boolean>(false);

trackCleanup(
  electronApi?.onOpenLocation(() => {
    openLocationVisible.value = true;
  })
);

const onOpenLocationMenu = (): void => {
  if (props.omex) {
    return;
  }

  openLocationVisible.value = true;
};

// Folder access (for OpenCOR's Web app), so that the files in a folder can be read (see webAppFolders.ts).
// Note: we keep track of our folders, so that our main menu can list them and our open location dialog can tell whether
//       a path may be that of a file in one of them, i.e. whether it contains the root or the name of one of them (see
//       OpenLocationDialog.vue).

const folders = vue.shallowRef<webAppFolders.WebAppFolder[]>([]);
const folderRoots = vue.computed<string[]>(() => folders.value.map((folder) => folder.root));
const folderNames = vue.computed<string[]>(() => folders.value.flatMap((folder) => [folder.root, folder.handle.name]));

const loadFolders = async (): Promise<void> => {
  folders.value = await webAppFolders.folders();
};

if (!electronApi && isFullWebApp.value) {
  void loadFolders();

  trackCleanup(
    webAppFolders.onChange(() => {
      void loadFolders();
    })
  );
}

const onGrantFolderAccessMenu = async (): Promise<void> => {
  const folder = await webAppFolders.grantFolderAccess();

  if (folder) {
    addToast({
      severity: 'info',
      summary: 'Folder Access Granted',
      detail: `OpenCOR's Web app can now read the files in the "${folder.handle.name}" folder.`
    });
  }
};

// Note: the files that are open keep the path under which they were opened, even if they are in a folder that gets
//       forgotten.

const onForgetFolderMenu = (root: string): void => {
  void webAppFolders.forgetFolder(root);
};

const onForgetAllFoldersMenu = (): void => {
  void webAppFolders.forgetAllFolders();
};

const onOpenLocation = (url: string): void => {
  // Note #1: no matter whether this is OpenCOR or OpenCOR's Web app, we always retrieve the file contents of a remote
  //          file. We could, in OpenCOR, rely on libOpenCOR to retrieve it for us, but this would block the UI. To
  //          retrieve the file here means that it is done asynchronously, which in turn means that the UI is not
  //          blocked and that we can show a spinning wheel to indicate that something is happening.
  // Note #2: in OpenCOR's Web app, a local file is in a folder to which the user has granted access (see
  //          OpenLocationDialog.vue). We are called in response to a user activation (i.e. a click or a key press), so
  //          we can ask the user for permission to read that folder, if needed.

  if (isFolderFilePath(url)) {
    void folderFile(url, true).then((file: File | null) => {
      if (file) {
        openFile(file);
      }
    });

    return;
  }

  openFile(url);
};

// Open sample Lorenz.

trackCleanup(
  electronApi?.onOpenSampleLorenz(() => {
    onOpenSampleLorenzMenu();
  })
);

const onOpenSampleLorenzMenu = (): void => {
  if (props.omex) {
    return;
  }

  openFile('https://github.com/opencor/webapp/raw/refs/heads/main/tests/models/ui/lorenz.omex');
};

// Reopen a file from the recent files menu.
// Note #1: OpenCOR's main process keeps track of OpenCOR's recent files (see MainWindow.fileClosed()), so we only need
//          to do it for OpenCOR's Web app, and only for the current session.
// Note #2: in OpenCOR's Web app, a local file is only known by its name, so we keep track of what is needed to reopen
//          it, i.e. its file handle, if any (see droppedFileHandle() and ContentsComponent.doSaveFileAs()), or its File
//          object. Similarly, a file opened using a data URL only exists in memory (see common.isDataUrlFileName()), so
//          we keep track of its contents, so that it can be reopened under the same name, but only for the current
//          session, including in OpenCOR where we keep them for the main process to ask us to reopen the file (see
//          closedInMemoryFiles). A file opened using some contents cannot be reopened.
// Note #3: in OpenCOR, a dropped file that has no path also only exists in memory (see common.isInMemoryFilePath()), so
//          we keep track of its File object, as for a file opened using a data URL.

interface RecentFile {
  filePath: string;
  source: string | File | FileSystemFileHandle | Uint8Array;
  closedAt: number;
}

interface ClosedInMemoryFile {
  filePath: string;
  contents: Uint8Array | File;
}

const openedFiles = new Map<string, File | Uint8Array>();
const closedInMemoryFiles = new Map<string, ClosedInMemoryFile>();
// Note: keyed by the canonical path of the file since that is what our main process refers to it by. It only lists up
//       to MAX_RECENT_FILES files, so we never need to keep more than that.

// Keep track of our recent files between sessions of OpenCOR's Web app.
// Note #1: only a recent file that is a remote file (i.e. a URL) or a local file with a file handle can be stored, so a
//          recent file that only exists in memory is still only kept for the current session (see Note #2 about
//          reopening a file above).
// Note #2: unlike OpenCOR, which can only have one instance, OpenCOR's Web app can have several instances (e.g., in
//          different tabs), which all share our stored recent files. So, we never overwrite them, but update them (see
//          webAppStorage.update()), and we reload them whenever they get updated by any instance, including this one
//          (see webAppStorage.onChange()).
// Note #3: our recent files are our session recent files and our stored recent files, listed from the most recently
//          closed one, so that both kinds of recent files are listed as if they were one.
// Note #4: if our stored recent files cannot be updated (e.g., if IndexedDB is not available), then we still update
//          them in memory, so that they are at least kept for the current session.

const RECENT_FILES_STORAGE_KEY = 'recentFiles';

interface StoredRecentFile extends RecentFile {
  source: string | FileSystemFileHandle;
}

const isStorableSource = (source: unknown): source is string | FileSystemFileHandle => {
  return (
    typeof source === 'string' ||
    (typeof FileSystemFileHandle !== 'undefined' && source instanceof FileSystemFileHandle)
  );
};

const isStoredRecentFile = (value: unknown): value is StoredRecentFile => {
  return (
    common.isObject(value) &&
    typeof value.filePath === 'string' &&
    isStorableSource(value.source) &&
    typeof value.closedAt === 'number'
  );
};

const storedRecentFilesFrom = (value: unknown): StoredRecentFile[] => {
  return Array.isArray(value) ? value.filter(isStoredRecentFile).slice(0, MAX_RECENT_FILES) : [];
};

const sessionRecentFiles = vue.shallowRef<RecentFile[]>([]);
const storedRecentFiles = vue.shallowRef<StoredRecentFile[]>([]);
const recentFiles = vue.computed<RecentFile[]>(() => {
  const res: RecentFile[] = [];

  for (const recentFile of [...sessionRecentFiles.value, ...storedRecentFiles.value].sort(
    (recentFile1, recentFile2) => recentFile2.closedAt - recentFile1.closedAt
  )) {
    if (!res.some((existingRecentFile) => existingRecentFile.filePath === recentFile.filePath)) {
      res.push(recentFile);
    }
  }

  return res.slice(0, MAX_RECENT_FILES);
});
const recentFilePaths = vue.computed<string[]>(() => {
  return recentFiles.value.map((recentFile) => recentFile.filePath);
});

const loadStoredRecentFiles = async (): Promise<void> => {
  storedRecentFiles.value = storedRecentFilesFrom(await webAppStorage.load(RECENT_FILES_STORAGE_KEY));
};

const updateStoredRecentFiles = (updater: (recentFiles: StoredRecentFile[]) => StoredRecentFile[]): void => {
  void webAppStorage
    .update(RECENT_FILES_STORAGE_KEY, (oldValue: unknown) => updater(storedRecentFilesFrom(oldValue)))
    .then((newStoredRecentFiles: StoredRecentFile[] | null) => {
      storedRecentFiles.value = newStoredRecentFiles ?? updater(storedRecentFiles.value);
    });
};

if (!electronApi && isFullWebApp.value) {
  void loadStoredRecentFiles();

  trackCleanup(
    webAppStorage.onChange(RECENT_FILES_STORAGE_KEY, () => {
      void loadStoredRecentFiles();
    })
  );
}

const removeRecentFile = (filePath: string): void => {
  if (sessionRecentFiles.value.some((recentFile) => recentFile.filePath === filePath)) {
    sessionRecentFiles.value = sessionRecentFiles.value.filter((recentFile) => recentFile.filePath !== filePath);
  }

  if (storedRecentFiles.value.some((recentFile) => recentFile.filePath === filePath)) {
    updateStoredRecentFiles((recentFiles) => recentFiles.filter((recentFile) => recentFile.filePath !== filePath));
  }
};

const addRecentFile = (filePath: string, fileHandle?: FileSystemFileHandle): void => {
  const file = openedFiles.get(filePath);

  openedFiles.delete(filePath);

  if (electronApi) {
    if (!(file instanceof Uint8Array) && !(file instanceof File && common.isInMemoryFilePath(filePath))) {
      return;
    }

    let canonicalFilePath: string;

    try {
      canonicalFilePath = locApi.fileManager.canonicalPath(filePath);
    } catch (error: unknown) {
      console.warn(`OpenCOR: failed to canonicalise a file path (${filePath}):`, common.formatError(error));

      return;
    }

    closedInMemoryFiles.delete(canonicalFilePath);
    closedInMemoryFiles.set(canonicalFilePath, { filePath, contents: file });

    for (const oldCanonicalFilePath of closedInMemoryFiles.keys()) {
      if (closedInMemoryFiles.size <= MAX_RECENT_FILES) {
        break;
      }

      closedInMemoryFiles.delete(oldCanonicalFilePath);
    }

    return;
  }

  if (!isFullWebApp.value) {
    return;
  }

  const source = fileHandle ?? (common.isUrl(filePath) ? filePath : file);

  if (!source) {
    return;
  }

  const recentFile: RecentFile = { filePath, source, closedAt: Date.now() };
  const isNotRecentFile = (otherRecentFile: RecentFile): boolean => otherRecentFile.filePath !== filePath;

  if (isStoredRecentFile(recentFile)) {
    sessionRecentFiles.value = sessionRecentFiles.value.filter(isNotRecentFile);

    updateStoredRecentFiles((recentFiles) =>
      [recentFile, ...recentFiles.filter(isNotRecentFile)].slice(0, MAX_RECENT_FILES)
    );
  } else {
    sessionRecentFiles.value = [recentFile, ...sessionRecentFiles.value.filter(isNotRecentFile)].slice(
      0,
      MAX_RECENT_FILES
    );
  }
};

const onReopenMenu = async (filePath: string): Promise<void> => {
  const recentFile = recentFiles.value.find((recentFile) => recentFile.filePath === filePath);

  if (!recentFile) {
    return;
  }

  // Make sure that we can read a local file that has a file handle.
  // Note #1: this is needed for a file handle that was stored in a previous session (see RECENT_FILES_STORAGE_KEY), in
  //          which case the Web browser asks the user whether we can read the file. If the user refuses, then we keep
  //          the file in our recent files, so that the user can try again later.
  // Note #2: asking for permission may fail (e.g., without a user activation), in which case we report the issue and
  //          also keep the file in our recent files.

  if (typeof FileSystemFileHandle !== 'undefined' && recentFile.source instanceof FileSystemFileHandle) {
    try {
      if (!(await common.hasFilePermission(recentFile.source, 'read'))) {
        return;
      }
    } catch (error: unknown) {
      reportFileIssue(filePath, common.formatMessage(common.formatError(error)));

      return;
    }
  }

  removeRecentFile(filePath);

  if (recentFile.source instanceof Uint8Array) {
    openFile(recentFile.source, filePath);

    return;
  }

  if (typeof recentFile.source === 'string' || recentFile.source instanceof File) {
    openFile(recentFile.source);

    return;
  }

  // Retrieve the current contents of the file through its file handle, and keep track of its file handle so that it can
  // still be saved where it is.

  let file: File;

  try {
    file = await recentFile.source.getFile();
  } catch (error: unknown) {
    reportFileIssue(filePath, common.formatMessage(common.formatError(error)));

    return;
  }

  await setFileHandle(file, recentFile.source);

  openFile(file);
};

// Note: in OpenCOR, our main process clears its recent files itself, but it lets us know about it so that we can
//       release the contents of the files that only existed in memory and were then closed (see addRecentFile()).

trackCleanup(
  electronApi?.onClearRecentFiles(() => {
    closedInMemoryFiles.clear();
  })
);

const onClearRecentFilesMenu = (): void => {
  sessionRecentFiles.value = [];

  updateStoredRecentFiles(() => []);
};

// Session of OpenCOR's Web app, i.e. the files that are open and the file that is selected (see webAppSession.ts).
// Note #1: we only start keeping track of our session once we are initialised, since this is when files can be opened,
//          and once it has been restored (see restoreSession()).
// Note #2: only a file that is a remote file (i.e. a URL) or a local file with a file handle can be part of our
//          session, and if the selected file cannot be part of it, then the first file that can be part of it is
//          selected instead, like in OpenCOR (see currentFilesToReopen() in MainWindow.ts).

let sessionStarted = false;

const updateSession = (): void => {
  if (!sessionStarted || !contentsRef.value) {
    return;
  }

  const files: webAppSession.WebAppSessionFile[] = [];

  for (const openedFile of contentsRef.value.openedFiles) {
    const source = openedFile.fileHandle ?? (common.isUrl(openedFile.filePath) ? openedFile.filePath : null);

    if (source) {
      files.push({ filePath: openedFile.filePath, source });
    }
  }

  const selectedFilePath = contentsRef.value.selectedFilePath;

  webAppSession.update(
    files,
    files.some((file) => file.filePath === selectedFilePath) ? selectedFilePath : (files[0]?.filePath ?? '')
  );
};

// Restore the given session, i.e. reopen its files and reselect its selected file.
// Note #1: we can't ask the user for permission to read a local file since there is no user activation at startup (see
//          common.hasFilePermission()). So, we only reopen a local file if we still have permission to read it (e.g.,
//          if the user allowed it on every visit), otherwise we add it to our recent files, so that the user can reopen
//          it (and grant us permission to read it) from there.
// Note #2: a local file that cannot be read anymore (e.g., if it has been moved or deleted) is reported as an issue,
//          like in OpenCOR.

const restoreSession = async (session: webAppSession.WebAppSession): Promise<void> => {
  const files: (string | File)[] = [];
  const unreadableFiles: StoredRecentFile[] = [];

  for (const sessionFile of session.files) {
    if (typeof sessionFile.source === 'string') {
      files.push(sessionFile.source);

      continue;
    }

    try {
      if (!(await common.hasFilePermission(sessionFile.source, 'read', false))) {
        unreadableFiles.push({ filePath: sessionFile.filePath, source: sessionFile.source, closedAt: Date.now() });

        continue;
      }

      const file = await sessionFile.source.getFile();

      await setFileHandle(file, sessionFile.source);

      files.push(file);
    } catch (error: unknown) {
      reportFileIssue(sessionFile.filePath, common.formatMessage(common.formatError(error)));
    }
  }

  if (unreadableFiles.length) {
    const unreadableFilePaths = unreadableFiles.map((unreadableFile) => unreadableFile.filePath);

    updateStoredRecentFiles((recentFiles) =>
      [
        ...unreadableFiles,
        ...recentFiles.filter((recentFile) => !unreadableFilePaths.includes(recentFile.filePath))
      ].slice(0, MAX_RECENT_FILES)
    );
  }

  await openFiles(files);

  await contentsRef.value?.selectFile(session.selectedFilePath);
};

const startSession = async (): Promise<void> => {
  const session = await webAppSession.start();

  if (session) {
    await restoreSession(session);
  }

  sessionStarted = true;

  updateSession();
};

vue.watch(
  () => [contentsRef.value?.openedFiles, contentsRef.value?.selectedFilePath],
  () => {
    updateSession();
  }
);

// Recent files, as listed on our start screen (see BackgroundComponent.vue).
// Note: in OpenCOR, our recent files are kept by our main process, which lets us know about them (see
//       recentFilePathsUpdated() in MainWindow.ts) and which must be the one to reopen them (as if they were reopened
//       using its Reopen menu, see reopenRecentFile() in MainWindow.ts). In OpenCOR's Web app, they are those of our
//       Reopen menu.

const mainProcessRecentFilePaths = vue.ref<string[]>([]);

trackCleanup(
  electronApi?.onRecentFiles((filePaths: string[]) => {
    mainProcessRecentFilePaths.value = filePaths;
  })
);

const startScreenRecentFilePaths = vue.computed<string[]>(() => {
  return electronApi ? mainProcessRecentFilePaths.value : recentFilePaths.value;
});

const onOpenRecentFileAction = (filePath: string): void => {
  if (electronApi) {
    electronApi.reopenRecentFile(filePath);
  } else {
    void onReopenMenu(filePath);
  }
};

// Note: in OpenCOR, our main process removes the recent file itself, but we must also release the contents that we kept
//       for it if it only existed in memory (see addRecentFile()).

const onRemoveRecentFileAction = (filePath: string): void => {
  if (electronApi) {
    closedInMemoryFiles.delete(filePath);

    electronApi.removeRecentFile(filePath);
  } else {
    removeRecentFile(filePath);
  }
};

// Actions of our start screen (see BackgroundComponent.vue).
// Note: unlike our main menu, our start screen is not disabled while our UI is not enabled, and our contents are only
//       inert while our UI is blocked and no dialog is shown (see updateInertElements()), so its actions may still get
//       triggered while our UI is not enabled, in which case we ignore them.

const startScreenAction = <T extends unknown[]>(action: (...args: T) => void): ((...args: T) => void) => {
  return (...args: T): void => {
    if (compUiEnabled.value) {
      action(...args);
    }
  };
};

const onStartScreenOpen = startScreenAction(onOpenAction);
const onStartScreenOpenRecentFile = startScreenAction(onOpenRecentFileAction);
const onStartScreenOpenLocation = startScreenAction(onOpenLocationMenu);
const onStartScreenOpenSampleLorenz = startScreenAction(onOpenSampleLorenzMenu);
const onStartScreenRemoveRecentFile = startScreenAction(onRemoveRecentFileAction);

// Save.

trackCleanup(
  electronApi?.onSave(() => {
    onSaveMenu();
  })
);

const onSaveMenu = (): void => {
  if (props.omex) {
    return;
  }

  contentsRef.value?.saveCurrentFile();
};

// Save as.

trackCleanup(
  electronApi?.onSaveAs(() => {
    onSaveAsMenu();
  })
);

const onSaveAsMenu = (): void => {
  if (props.omex) {
    return;
  }

  contentsRef.value?.saveCurrentFileAs();
};

// Download.
// Note: this is only offered in OpenCOR's Web app when the Web browser has no save file picker (see
//       common.hasSaveFilePicker()), in which case saving a file as another file downloads it.

const onDownloadMenu = (): void => {
  if (props.omex) {
    return;
  }

  contentsRef.value?.saveCurrentFileAs();
};

// Next file and previous file.

trackCleanup(
  electronApi?.onNextFile(() => {
    onNextFileMenu();
  })
);

const onNextFileMenu = (): void => {
  void contentsRef.value?.selectNextFile();
};

trackCleanup(
  electronApi?.onPreviousFile(() => {
    onPreviousFileMenu();
  })
);

const onPreviousFileMenu = (): void => {
  void contentsRef.value?.selectPreviousFile();
};

// Close.

trackCleanup(
  electronApi?.onClose(() => {
    onCloseMenu();
  })
);

const onCloseMenu = (): void => {
  if (props.omex) {
    return;
  }

  contentsRef.value?.closeCurrentFile();
};

// Close all.

trackCleanup(
  electronApi?.onCloseAll(() => {
    onCloseAllMenu();
  })
);

const onCloseAllMenu = (): void => {
  if (props.omex) {
    return;
  }

  contentsRef.value?.closeAllFiles();
};

// Reset all.

const resetAllVisible = vue.ref<boolean>(false);

trackCleanup(
  electronApi?.onResetAll(() => {
    resetAllVisible.value = true;
  })
);

// Note: resetting all restarts OpenCOR, so we ask the user whether to save the files that have been modified first.

const onResetAll = async (): Promise<void> => {
  resetAllVisible.value = false;

  if ((await saveModifiedFiles('Reset All')) !== null) {
    userInputBlocked.value = true;

    electronApi?.resetAll();
  }
};

// Select.

trackCleanup(
  electronApi?.onSelect((filePath: string) => {
    handleExternalRequest(() => {
      contentsRef.value?.selectFile(filePath);
    });
  })
);

// A few things that can only be done when the component is mounted.

vue.onMounted(() => {
  // Make ourselves the active instance.

  setTrackedTimeout(() => {
    activateInstance();
  }, SHORT_DELAY);

  // Register our views with the view registry.
  // Note: this must be done in onMounted so that all components are available.

  const viewRegistry = useViewRegistry();

  // Note: the CellDL Editor is big, so we only load it when needed (see common/celldlRuntime.ts).

  viewRegistry.register({
    id: 'celldl-editor',
    category: ViewCategory.Editing,
    label: 'CellDL Editor',
    icon: { url: celldlIcon },
    component: vue.defineAsyncComponent(() => import('./views/CellDLEditorView.vue')),
    fileTypes: [locApi.FileType.UNKNOWN_FILE],
    supportsFile: locCommon.isCellDLFile
  });

  viewRegistry.register({
    id: 'simulation-experiment-standard',
    category: ViewCategory.Simulation,
    label: 'Standard Simulation Experiment',
    icon: 'pi pi-chart-line',
    component: SimulationExperimentStandardView,
    fileTypes: [locApi.FileType.CELLML_FILE, locApi.FileType.SEDML_FILE, locApi.FileType.COMBINE_ARCHIVE]
  });

  viewRegistry.register({
    id: 'simulation-experiment-interactive',
    category: ViewCategory.Simulation,
    label: 'Interactive Simulation Experiment',
    icon: 'pi pi-sliders-h',
    component: SimulationExperimentInteractiveView,
    fileTypes: [locApi.FileType.CELLML_FILE, locApi.FileType.SEDML_FILE, locApi.FileType.COMBINE_ARCHIVE]
  });
});

// Track the height of our main menu.

let stopTrackingMainMenuHeight: (() => void) | null = null;

vue.onMounted(() => {
  if (!isFullWebApp.value) {
    return;
  }

  void vue.nextTick().then(() => {
    const mainMenuElement = (mainMenuRef.value as unknown as { $el: HTMLElement })?.$el;
    const safeBlockUiElement = (safeBlockUiRef.value as unknown as { $el: HTMLElement })?.$el;

    if (mainMenuElement && safeBlockUiElement) {
      stopTrackingMainMenuHeight = vueCommon.trackElementHeight(
        mainMenuElement,
        safeBlockUiElement,
        '--main-menu-height'
      );
    }
  });
});

vue.onBeforeUnmount(() => {
  if (stopTrackingMainMenuHeight) {
    stopTrackingMainMenuHeight();

    stopTrackingMainMenuHeight = null;
  }
});

// Retrieve the action, if any, from the given URL.
// Note #1: we also include the hash since it is used to pass a model that is encoded as a data URL.
// Note #2: OpenCOR's Web app can't handle opencor:// links (the Web browser only lets a Web app handle a custom scheme
//          that starts with "web+"), but it can handle web+opencor:// links, if installed (see protocol_handlers in
//          manifest.webmanifest). In that case, the Web browser passes us the whole link, but encoded (including its
//          hash, if any), so we decode it (once, so that its arguments remain encoded, as for an opencor:// link).

const urlAction = (url: { search: string; hash: string }): string | null => {
  if (url.search.startsWith(`?${FULL_URI_SCHEME}`)) {
    return `${url.search.substring(1)}${url.hash}`.slice(FULL_URI_SCHEME.length);
  }

  let decodedSearch: string;

  try {
    decodedSearch = decodeURIComponent(url.search.substring(1));
  } catch {
    return null;
  }

  if (!decodedSearch.toLowerCase().startsWith(FULL_WEB_URI_SCHEME)) {
    return null;
  }

  return `${decodedSearch}${url.hash}`.slice(FULL_WEB_URI_SCHEME.length);
};

// Handle OpenCOR's Web app being launched again while it is already running, if it is installed (see launch_handler in
// manifest.webmanifest), in which case the Web browser focuses our window rather than opening a new one, like when
// trying to start a second instance of OpenCOR.
// Note #1: our launch queue consumer also gets called for the launch that opened our window, but the action of that
//          launch, if any, is that of our URL, which we already handle (see below). So, we skip it.
// Note #2: our launch queue consumer doesn't get called for the launch that opened our window if it was opened in a tab
//          (rather than as an installed Web app), so we also forget about that action once we have handled it. Our
//          launch queue consumer gets called straight away, while the action of our URL only gets handled once we are
//          initialised, so the action of the launch that opened our window cannot get handled twice.
// Note #3: we may be launched again before being initialised, in which case we wait for our initialisation to be done
//          before handling the launch (see below).
// Note #4: we may be launched with some files to open (i.e. the files that were opened with OpenCOR's Web app from the
//          file explorer, see file_handlers in manifest.webmanifest), including when we are first launched, in which
//          case we open them with their file handle, so that they can be saved where they are.

let initialLaunchAction: string | null = !electronApi && isFullWebApp.value ? urlAction(window.location) : null;

const whenInitialised = (callback: () => void): void => {
  if (!initialisingOpencorMessageVisible.value) {
    callback();

    return;
  }

  const stopWatching = vue.watch(initialisingOpencorMessageVisible, (newInitialisingOpencorMessageVisible: boolean) => {
    if (!newInitialisingOpencorMessageVisible) {
      stopWatching();

      callback();
    }
  });

  trackCleanup(stopWatching);
};

const launchQueue = (window as unknown as common.WindowWithLaunchQueue).launchQueue;

if (!electronApi && isFullWebApp.value && launchQueue) {
  const launchAction = (launchParams: common.WebAppLaunchParams): string | null => {
    try {
      return launchParams.targetURL ? urlAction(new URL(launchParams.targetURL)) : null;
    } catch (error: unknown) {
      console.warn('OpenCOR: failed to parse the URL of a launch:', common.formatError(error));

      return null;
    }
  };

  launchQueue.setConsumer((launchParams: common.WebAppLaunchParams) => {
    const launchFileHandles = (launchParams.files ?? []).filter(
      (fileHandle: FileSystemHandle): fileHandle is FileSystemFileHandle => fileHandle.kind === 'file'
    );

    if (launchFileHandles.length) {
      whenInitialised(() => {
        handleExternalRequest(() => {
          void openFileHandles(launchFileHandles);
        });
      });
    }

    const action = launchAction(launchParams);

    if (action === null) {
      return;
    }

    if (action === initialLaunchAction) {
      initialLaunchAction = null;

      return;
    }

    whenInitialised(() => {
      handleExternalRequest(() => {
        handleAction(action);
      });
    });
  });
}

// If an OMEX file is provided then open it (and then the Simulation Experiment view will be shown in isolation) or
// carry on as normal (i.e. the whole OpenCOR UI will be shown).

if (props.omex) {
  vue.watch(initialisingOpencorMessageVisible, (newInitialisingOpencorMessageVisible: boolean) => {
    if (!newInitialisingOpencorMessageVisible && props.omex) {
      openFile(props.omex);
    }
  });
} else {
  // A few additional things that can only be done when the component is mounted.

  vue.onMounted(() => {
    // Do what follows with a bit of a delay to give our background (with the OpenCOR logo) time to be renderered.

    setTrackedTimeout(() => {
      if (electronApi) {
        // Check for updates.
        // Note: the main process will actually check for updates if requested and if OpenCOR is packaged.

        electronApi.checkForUpdates(true);
      } else {
        // Handle the action passed to our Web app, if any.
        // Note #1: to use vue.nextTick() doesn't do the trick, so we have no choice but to use setTimeout().
        // Note #2: our watcher is created outside of our component's setup, so it is not automatically stopped when we
        //          get unmounted, hence we keep track of it.

        trackCleanup(
          vue.watch(initialisingOpencorMessageVisible, (newInitialisingOpencorMessageVisible: boolean) => {
            // Note: a query string that is not an action (e.g., some tracking parameters such as "?fbclid=..." or
            //       "?utm_source=..." added by the site that linked to us, or the query string of the page in which we
            //       are embedded) is none of our business, so we leave it (and the URL) alone.

            const action = newInitialisingOpencorMessageVisible ? null : urlAction(window.location);

            if (action !== null) {
              // Ensure that the URL is cleaned up.

              window.history.replaceState({}, document.title, window.location.pathname);

              initialLaunchAction = null;

              handleAction(action);
            }
          })
        );
      }
    }, SHORT_DELAY);
  });
}

/* TODO: enable once our GitHub integration is fully ready.
// GitHub integration.

const disconnectFromGitHubVisible = vue.ref<boolean>(false);

const deleteGitHubAccessToken = async (silent: boolean = false): Promise<void> => {
  if (!electronApi) {
    return;
  }

  try {
    await electronApi.deleteGitHubAccessToken();
  } catch (error: unknown) {
    if (silent) {
      console.warn('OpenCOR: failed to remove the stored GitHub access token:', common.formatError(error));
    } else {
      addToast({
        severity: 'warn',
        summary: 'Cannot Remove GitHub Access Token',
        detail: common.formatMessage(common.formatError(error))
      });
    }
  }
};

const loadGitHubAccessToken = async (): Promise<void> => {
  if (!electronApi || props.omex || !firebaseConfig) {
    return;
  }

  let gitHubAccessToken: string | null;

  try {
    gitHubAccessToken = await electronApi.loadGitHubAccessToken();
  } catch (error: unknown) {
    console.warn('OpenCOR: failed to load the GitHub access token:', common.formatError(error));

    return;
  }

  if (!gitHubAccessToken) {
    return;
  }

  connectingToGitHub.value = true;

  try {
    await checkGitHubAccessToken(gitHubAccessToken);
  } catch (error: unknown) {
    console.warn('OpenCOR: stored GitHub access token is no longer valid. Clearing it.', common.formatError(error));

    await deleteGitHubAccessToken(true);
  } finally {
    connectingToGitHub.value = false;
  }
};

const saveGitHubAccessToken = async (accessToken: string): Promise<void> => {
  if (!electronApi) {
    return;
  }

  try {
    const stored = await electronApi.saveGitHubAccessToken(accessToken);

    if (!stored) {
      addToast({
        severity: 'warn',
        summary: 'Cannot Remember GitHub Access Token',
        detail: 'The token could not be stored securely, so you will need to sign in again next time.'
      });
    }
  } catch (error: unknown) {
    addToast({
      severity: 'warn',
      summary: 'Cannot Remember GitHub Access Token',
      detail: common.formatMessage(common.formatError(error))
    });
  }
};

const checkGitHubAccessToken = async (accessToken: string): Promise<void> => {
  const client = new Octokit({ auth: accessToken });
  const user = await client.rest.users.getAuthenticated();

  octokit.value = client;

  if (electronApi) {
    await saveGitHubAccessToken(accessToken);
  }

  try {
    const reposResponse = await client.rest.repos.listForAuthenticatedUser({ affiliation: 'owner' });

    console.log(`Repositories for user ${user.data.login}:`);

    for (const repo of reposResponse.data) {
      console.log(`- ${repo.name} (${repo.private ? 'private' : 'public'}): ${repo.html_url}`);
    }
  } catch (error: unknown) {
    console.warn(`OpenCOR: failed to retrieve repositories for user ${user.data.login}:`, common.formatError(error));
  }
};

const onDisconnectFromGitHub = async (): Promise<void> => {
  try {
    await firebase.auth().signOut();

    octokit.value = null;

    await deleteGitHubAccessToken();

    if (electronApi) {
      await electronApi.clearGitHubCache();
    }
  } catch (error: unknown) {
    addToast({
      severity: 'error',
      summary: 'Cannot Sign Out of GitHub',
      detail: common.formatMessage(common.formatError(error))
    });
  } finally {
    disconnectFromGitHubVisible.value = false;
  }
};

const onGitHubButtonClick = async (): Promise<void> => {
  if (octokit.value) {
    disconnectFromGitHubVisible.value = true;

    return;
  }

  connectingToGitHub.value = true;

  try {
    // Note: the signing with popup will generate some messages in the console:
    //         Cross-Origin-Opener-Policy policy would block the window.closed call.
    //       Apparently, there is no way to avoid these messages (see
    //       https://reddit.com/r/Firebase/comments/146zcld/crossoriginopenerpolicy_policy_would_block_the/ for
    //       instance).

    const gitHubAuthProvider = new firebase.auth.GithubAuthProvider();

    gitHubAuthProvider.addScope('repo');

    const res = await firebase.auth().signInWithPopup(gitHubAuthProvider);
    const credential = res.credential as firebase.auth.OAuthCredential | null;

    if (!credential?.accessToken) {
      throw new Error('GitHub OAuth flow did not return an access token.');
    }

    const accessToken = credential.accessToken;

    await checkGitHubAccessToken(accessToken);
  } catch (error: unknown) {
    addToast({
      severity: 'error',
      summary: 'Cannot Sign In to GitHub',
      detail: common.formatMessage(common.formatError(error))
    });
  } finally {
    connectingToGitHub.value = false;
  }
}
*/
</script>

<style scoped>
/* TODO: enable once our GitHub integration is fully ready (see the GitHub button in our template).
.connected-to-github,
:deep(.connected-to-github .pi-github) {
  background-color: var(--p-green-100);
  border-color: var(--p-green-100);
  color: var(--p-green-600);
}

.connected-to-github:hover,
:deep(.connected-to-github:hover .pi-github) {
  background-color: var(--p-green-200) !important;
  border-color: var(--p-green-200) !important;
  color: var(--p-green-700);
}

.disconnected-from-github,
:deep(.disconnected-from-github .pi-github) {
  background-color: var(--p-red-100);
  border-color: var(--p-red-100);
  color: var(--p-red-600);
}

.disconnected-from-github:hover,
:deep(.disconnected-from-github:hover .pi-github) {
  background-color: var(--p-red-200) !important;
  border-color: var(--p-red-200) !important;
  color: var(--p-red-700);
}

.opencor-dark-mode .connected-to-github,
.opencor-dark-mode .opencor :deep(.connected-to-github .pi-github) {
  background-color: var(--p-green-800);
  border-color: var(--p-green-800);
  color: var(--p-green-300);
}

.opencor-dark-mode .connected-to-github:hover,
.opencor-dark-mode .opencor :deep(.connected-to-github:hover .pi-github) {
  background-color: var(--p-green-700) !important;
  border-color: var(--p-green-700) !important;
  color: var(--p-green-200);
}

.opencor-dark-mode .disconnected-from-github,
.opencor-dark-mode .opencor :deep(.disconnected-from-github .pi-github) {
  background-color: var(--p-red-800);
  border-color: var(--p-red-800);
  color: var(--p-red-300);
}

.opencor-dark-mode .disconnected-from-github:hover,
.opencor-dark-mode .opencor :deep(.disconnected-from-github:hover .pi-github) {
  background-color: var(--p-red-700) !important;
  border-color: var(--p-red-700) !important;
  color: var(--p-red-200);
}
*/

.opencor {
  height: 100%;
  overflow: hidden;
}

:deep(.p-overlay-mask) {
  border-radius: 0;
}

.with-main-menu {
  :deep(.p-dialog-mask) {
    padding-top: var(--main-menu-height) !important;
  }

  /**
   * Note #1: only our own blocking messages are shifted down since they are centred over the whole of OpenCOR (i.e.
   *          also over our main menu), unlike the blocking message of a view (e.g., CellDL Editor's loading message),
   *          which is centred over the view itself (and therefore already below our main menu).
   * Note #2: our initialising message is not shifted down since it replaces the message that is shown until OpenCOR has
   *          been loaded (see index.html), which is centred over the whole window (since it cannot know whether there
   *          will be a main menu and, if so, how tall it will be), so that both look like a single step (rather than
   *          our message jumping down once OpenCOR has been loaded).
   */

  :deep(.app-blocking-message:not(.initialising-opencor-message)) {
    margin-top: calc(0.5 * var(--main-menu-height));
  }
}
</style>
