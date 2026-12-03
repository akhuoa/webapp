<template>
  <div ref="rootRef" class="simulation-experiment-view standard-view toolbar-based-view h-full flex flex-col">
    <IssuesView v-if="issues.length" class="m-4 mb-0" style="height: calc(100% - 2rem);" :issues="issues" />
    <template v-else>
      <Toolbar class="shrink-0">
        <template #start>
          <!--
          Note: our toolbar wraps its contents when there is not enough room for them on one line (e.g., on a phone),
                rather than having them overflow (and be cut off). In that case, the separator before our delay is
                hidden if our delay has been wrapped (see delayWrapped).
          -->
          <div ref="toolbarStartRef" class="flex flex-wrap gap-1">
            <ToolbarButtonWidget ref="runPauseButtonRef"
              :icon="simulationStatus !== locSedApi.SedInstanceStatus.RUNNING ? 'pi pi-play-circle' : 'pi pi-pause-circle'"
              :accent="simulationStatus !== locSedApi.SedInstanceStatus.RUNNING ? 'primary' : 'warning'"
              :label="(simulationStatus === locSedApi.SedInstanceStatus.IDLE ? 'Run' : simulationStatus === locSedApi.SedInstanceStatus.RUNNING ? 'Pause' : 'Resume') + ' simulation'"
              shortcut="F9"
              :disabled="isFinishing"
              @click="onRunPause"
            />
            <ToolbarButtonWidget ref="stopButtonRef"
              icon="pi pi-stop-circle"
              accent="danger"
              label="Stop simulation"
              :disabled="isFinishing || simulationStatus === locSedApi.SedInstanceStatus.IDLE"
              @click="onStop"
            />
            <span class="toolbar-separator" role="separator" aria-orientation="vertical"></span>
            <ToolbarButtonWidget
              icon="pi pi-undo"
              label="Reset simulation settings"
              :disabled="simulationSettingsDisabled || !simulationSettingsChanged"
              @click="onResetSimulationSettings"
            />
            <span class="toolbar-separator" role="separator" aria-orientation="vertical"></span>
            <ToolbarButtonWidget
              icon="pi pi-eraser"
              label="Clear simulation data"
              :disabled="isFinishing || simulationStatus !== locSedApi.SedInstanceStatus.IDLE || !hasSimulationData"
              @click="onClearSimulationData"
            />
            <span class="toolbar-separator" :class="{ invisible: delayWrapped }" role="separator" aria-orientation="vertical"></span>
            <div ref="delayRef" class="delay">
              <span class="delay-label" aria-hidden="true">Delay</span>
              <WheelWidget v-model="delayPosition"
                :steps="DELAY_STEPS"
                :majorSteps="DELAY_MAJOR_STEPS"
                ariaLabel="Delay between two output points"
                :ariaValueText="delayText"
              />
              <span class="delay-value" aria-hidden="true">{{ delayText }}</span>
            </div>
            <!--
            Note: our run status is announced by assistive technologies through a visually hidden live region (which
                  must exist before its contents change for them to get announced, and which doesn't affect our layout).
                  That live region doesn't include the progress of a running simulation since it would otherwise get
                  announced every time it changes (our progress bar already exposes it).
            -->
            <span v-if="runStatus" class="run-status" :class="`run-status-${runStatus.type}`" aria-hidden="true">
              <i :class="runStatus.icon"></i>
              <span>{{ runStatus.label }}</span>
            </span>
            <span class="sr-only" role="status">{{ runStatusAnnouncement }}</span>
          </div>
        </template>
        <template #end>
          <!--
          Note: our placeholder buttons are not needed when we use a narrow layout, in which case they would only take
                some room (or even a line of their own, if our toolbar's contents were to be wrapped).
          -->
          <div class="flex gap-1 invisible" :class="{ hidden: narrowLayout }">
            <ToolbarButtonWidget icon="pi pi-download" />
            <ToolbarButtonWidget icon="pi pi-cog" />
          </div>
        </template>
      </Toolbar>
      <ProgressBar class="run-progress" :class="{ 'run-progress-visible': progress > 0 }" aria-label="Simulation progress" :showValue="false" :value="progress" />
      <div class="grow flex flex-col min-h-0">
        <Splitter class="border-none! flex-1 m-0 min-h-0" layout="vertical">
          <SplitterPanel :size="simulationOnly ? 100 : 89">
            <!--
            Note: our side panel is stacked above our plot when we use a narrow layout (see narrowLayout), in which case
                  we use a vertical splitter. Our splitter is not remounted when our layout changes, and its panels have
                  the sizes of our current layout (see useSidePanelSplitter()).
            -->
            <Splitter :layout="narrowLayout ? 'vertical' : 'horizontal'" @resizeend="onSidePanelResizeEnd">
              <SplitterPanel :class="narrowLayout ? 'min-h-24' : 'min-w-56'" :size="sidePanelSizes[0]">
                <ScrollPanel class="h-full">
                  <div ref="sidePanelRef" class="side-panel">
                    <SimulationPropertyEditor v-if="instanceTask && uniformTimeCourse" :key="simulationSettingsKey" :uniformTimeCourse="uniformTimeCourse" :instanceTask="instanceTask" :disabled="simulationSettingsDisabled" @updated="onSimulationSettingsUpdated" />
                    <!-- <SolversPropertyEditor />
                    <GraphsPropertyEditor />
                    <ParametersPropertyEditor /> -->
                    <section class="side-panel-section">
                      <h3 class="opencor-section-title opencor-section-title-small">Plot</h3>
                      <div class="side-panel-fields">
                        <FloatLabel variant="on">
                          <Select
                            v-model="xParameter"
                            ariaLabel="X axis"
                            filter
                            filterMode="lenient"
                            :options="parameters"
                            size="small"
                            class="w-full"
                            :appendTo="appendTarget"
                            @change="onParameterChange"
                          />
                          <label>X axis</label>
                        </FloatLabel>
                        <FloatLabel variant="on">
                          <Select
                            v-model="yParameter"
                            ariaLabel="Y axis"
                            filter
                            filterMode="lenient"
                            :options="parameters"
                            size="small"
                            class="w-full"
                            :appendTo="appendTarget"
                            @change="onParameterChange"
                          />
                          <label>Y axis</label>
                        </FloatLabel>
                      </div>
                    </section>
                  </div>
                </ScrollPanel>
              </SplitterPanel>
              <SplitterPanel class="relative" :size="sidePanelSizes[1]">
                <GraphPanelWidget
                  :key="'standard-graph-panel'"
                  :class="{ 'invisible pointer-events-none': runIssuesShown }"
                  :data="data"
                  :showLegend="false"
                  :live="runStatus?.type === 'running' || runStatus?.type === 'paused'"
                />
                <!--
                Note: our console is not shown in simulation-only mode, so the issues of a failed run are shown instead
                      of our plot (as in the Interactive view), until our next run or until our simulation data gets
                      cleared (see runIssuesShown).
                -->
                <IssuesView v-if="runIssuesShown" class="absolute inset-0 m-4" :issues="runIssues" />
              </SplitterPanel>
            </Splitter>
          </SplitterPanel>
          <SplitterPanel v-if="!simulationOnly" class="console-panel flex flex-col" :size="11">
            <div class="console-header">
              <span class="opencor-section-title opencor-section-title-small">Console</span>
              <div class="flex gap-0.5">
                <ToolbarButtonWidget
                  v-bind="copyToClipboard.buttonProps('Copy console')"
                  small
                  tooltipAlign="end"
                  @click="copyConsole"
                />
                <ToolbarButtonWidget
                  icon="pi pi-eraser"
                  label="Clear console"
                  small
                  tooltipAlign="end"
                  @click="clearConsole"
                />
              </div>
            </div>
            <div ref="editorRef" class="grow min-h-0 console overflow-y-auto px-3 pb-1.5 leading-[1.42] text-[13px] select-text">
              <div v-html="consoleHeader"></div>
              <div v-for="consoleEntry in consoleEntries" :key="consoleEntry.id" v-html="consoleEntry.html"></div>
            </div>
          </SplitterPanel>
        </Splitter>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { PlotData } from '@opencor/plot';
import * as vueusecore from '@vueuse/core';

import * as vue from 'vue';

import * as colors from '../../common/colors';
import * as common from '../../common/common';
import { MEDIUM_DELAY, STOP_RUN_TIMEOUT, TOAST_LIFE } from '../../common/constants';
import * as locCommon from '../../common/locCommon';
import * as vueCommon from '../../common/vueCommon';
import * as locApi from '../../libopencor/locApi';
import * as locSedApi from '../../libopencor/locSedApi';

import { useOpenCORContext, useOpenCORKeyStroke } from '../OpenCORContext';

import './simulation-experiment-view.css';

const props = defineProps<{
  file: locApi.File;
  isActiveFile: boolean;
}>();

const emit = defineEmits<{
  simulationData: [];
}>();

const { simulationOnly } = useOpenCORContext();

const rootRef = vue.shallowRef<HTMLElement | null>(null);
const editorRef = vue.shallowRef<HTMLElement | null>(null);
const runPauseButtonRef = vue.useTemplateRef<{ $el: HTMLElement }>('runPauseButtonRef');
const stopButtonRef = vue.useTemplateRef<{ $el: HTMLElement }>('stopButtonRef');
const document = props.file.document();
const documentIssues = document.issues();
const isDocumentValid = documentIssues.length === 0;
const uniformTimeCourse = isDocumentValid ? (document.simulation(0) as locApi.SedUniformTimeCourse) : null;
const instance = isDocumentValid ? document.instantiate() : null;
const issues = documentIssues.length > 0 ? documentIssues : (instance?.issues() ?? []);
const instanceTask = issues.length > 0 ? null : (instance?.task(0) ?? null);
const parameters = vue.ref<string[]>([]);
const xParameter = vue.ref(instanceTask ? instanceTask.voiName() : '');
const yParameter = vue.ref(instanceTask ? instanceTask.stateName(0) : '');

const data = vue.ref<PlotData>({
  xAxis: { title: instanceTask ? common.escapeHtml(xParameter.value) : undefined },
  yAxis: { title: instanceTask ? common.escapeHtml(yParameter.value) : undefined },
  traces: []
});

// Our console, i.e. a header (the path of our file) followed by some entries (e.g., the issues of a simulation run or
// its simulation time), each of which is some HTML (indented using non-breaking spaces, so that it is also indented
// when copied as plain text, see copyConsole()).
// Note: each entry is rendered on its own (rather than as part of a single HTML string), so that adding an entry
//       doesn't re-render our whole console, and we only keep our most recent entries, so that our console doesn't keep
//       growing (e.g., when running many simulations).

interface ConsoleEntry {
  id: number;
  html: string;
}

const MAX_CONSOLE_ENTRIES = 1000;

const consoleHeader = `<b>${common.escapeHtml(props.file.path())}</b>`;
const consoleEntries = vue.shallowReactive<ConsoleEntry[]>([]);
let nextConsoleEntryId = 0;

const addConsoleEntry = (html: string): void => {
  consoleEntries.push({ id: nextConsoleEntryId++, html: `&nbsp;&nbsp;${html}` });

  if (consoleEntries.length > MAX_CONSOLE_ENTRIES) {
    consoleEntries.splice(0, consoleEntries.length - MAX_CONSOLE_ENTRIES);
  }
};

const progress = vue.ref<number>(0);
const simulationStatus = vue.ref<locSedApi.SedInstanceStatus>(instance?.status() ?? locSedApi.SedInstanceStatus.IDLE);

// Whether we use a narrow layout, i.e. whether our side panel is stacked above our plot (see our template).

const narrowLayout = vueCommon.useNarrowLayout(rootRef);
const { sizes: sidePanelSizes, onResizeEnd: onSidePanelResizeEnd } = vueCommon.useSidePanelSplitter(narrowLayout);

vueCommon.useSplitterGrips(rootRef);

// The outcome of our last simulation run, if any, and the status of our simulation, which we show in our toolbar.

interface LastRun {
  outcome: 'completed' | 'issues' | 'stopped' | 'failed';
  time?: number;
  delayed?: boolean; // Whether a delay was used at some point during the run (see runDelayed).
}

const lastRun = vue.ref<LastRun | null>(null);

// Whether our simulation run is finishing, i.e. whether its run is over, but its results have yet to be plotted and our
// UI to be painted with them (or, if it failed, while we try to stop our instance, for up to STOP_RUN_TIMEOUT, see
// onRunPause()), during which a new run cannot be started (nor our current run be stopped).

const isFinishing = vue.ref<boolean>(false);

// Keep track of whether our Stop button had the keyboard focus when our simulation became idle, i.e. when our Stop
// button got disabled (and therefore lost the keyboard focus), so that we can give the keyboard focus to our Run/Pause
// button once our run is over (see onRunPause()).
// Note: we need to check this synchronously, i.e. before our Stop button gets disabled.

let stopButtonHadFocus = false;

vue.watch(
  simulationStatus,
  (status) => {
    if (status === locSedApi.SedInstanceStatus.IDLE && stopButtonRef.value?.$el === window.document.activeElement) {
      stopButtonHadFocus = true;
    }
  },
  { flush: 'sync' }
);

// Give the keyboard focus to our Run/Pause button, unless the keyboard focus has gone somewhere else in the meantime
// (i.e. somewhere else than <body> or one of our Run/Pause and Stop buttons, which may keep the keyboard focus once
// disabled, depending on the browser).

const focusRunPauseButton = async (): Promise<void> => {
  await vue.nextTick();

  if (isUnmounted) {
    return;
  }

  const activeElement = window.document.activeElement;

  if (
    !activeElement ||
    activeElement === window.document.body ||
    activeElement === runPauseButtonRef.value?.$el ||
    activeElement === stopButtonRef.value?.$el
  ) {
    runPauseButtonRef.value?.$el?.focus();
  }
};

// Give the keyboard focus back to the simulation setting that was being edited when our run was started using F9, if
// any, once our run is over, since it got blurred so that its value could be committed (see onRunPause()), unless the
// keyboard focus has gone somewhere else in the meantime (i.e. somewhere else than <body>).

let settingBlurredForRun: HTMLElement | null = null;

const focusSettingBlurredForRun = async (): Promise<void> => {
  const setting = settingBlurredForRun;

  settingBlurredForRun = null;

  if (!setting) {
    return;
  }

  await vue.nextTick();

  if (isUnmounted) {
    return;
  }

  const activeElement = window.document.activeElement;

  if (
    (!activeElement || activeElement === window.document.body) &&
    setting.isConnected &&
    !setting.matches(':disabled')
  ) {
    setting.focus();
  }
};

// The status of our simulation run.
// Note: our console is not shown when we are in simulation-only mode, so we only refer to it when it is shown.

const seeConsole = vue.computed<string>(() => {
  return simulationOnly.value ? '' : ' (see console)';
});

const runStatus = vue.computed<{ type: string; icon: string; label: string } | null>(() => {
  const percentage = Math.round(progress.value);

  if (simulationStatus.value === locSedApi.SedInstanceStatus.RUNNING || isFinishing.value) {
    return { type: 'running', icon: 'pi pi-hourglass', label: `Running... ${percentage}%` };
  }

  if (simulationStatus.value === locSedApi.SedInstanceStatus.PAUSED) {
    return { type: 'paused', icon: 'pi pi-pause', label: `Paused at ${percentage}%` };
  }

  switch (lastRun.value?.outcome) {
    case 'completed':
      return {
        type: 'completed',
        icon: 'pi pi-check-circle',
        label: `Completed in ${common.formatTime(lastRun.value.time ?? 0)}${lastRun.value.delayed ? ' (with a delay)' : ''}`
      };
    case 'issues':
      return {
        type: 'issues',
        icon: 'pi pi-exclamation-triangle',
        label: `Completed with issues${seeConsole.value}`
      };
    case 'stopped':
      return { type: 'stopped', icon: 'pi pi-stop-circle', label: 'Stopped' };
    case 'failed':
      return { type: 'failed', icon: 'pi pi-times-circle', label: `Failed${seeConsole.value}` };
    default:
      return null;
  }
});

// Our run status, as announced by assistive technologies (see our template).
// Note: our run status may not change when it is reported (e.g., if our run fails to start after our previous run did
//       too), in which case it wouldn't get announced, so we can clear it and only set it again a bit later (since
//       assistive technologies may not notice a change that is undone straightaway), see reannounceRunStatus().

const runStatusAnnouncementCleared = vue.ref<boolean>(false);
let runStatusAnnouncementTimer: ReturnType<typeof setTimeout> | undefined;

const runStatusAnnouncement = vue.computed<string>(() => {
  if (runStatusAnnouncementCleared.value) {
    return '';
  }

  return runStatus.value?.type === 'running' ? 'Running...' : (runStatus.value?.label ?? '');
});

const reannounceRunStatus = (): void => {
  clearTimeout(runStatusAnnouncementTimer);

  runStatusAnnouncementCleared.value = true;

  runStatusAnnouncementTimer = setTimeout(() => {
    runStatusAnnouncementTimer = undefined;

    runStatusAnnouncementCleared.value = false;
  }, MEDIUM_DELAY);
};

// Consider our run as having failed, making sure that it gets announced (see reannounceRunStatus()).

const markRunAsFailed = (): void => {
  lastRun.value = { outcome: 'failed' };

  reannounceRunStatus();
};

// Hide the status of our last run after a while (i.e. as long as a toast would be shown) if it is only a confirmation
// (i.e. our simulation has either completed or been stopped), but keep it if it requires people's attention (i.e. our
// simulation has issues or has failed).

let runStatusTimer: ReturnType<typeof setTimeout> | undefined;

vue.watch(
  () => runStatus.value?.type,
  (type) => {
    clearTimeout(runStatusTimer);

    if (type === 'completed' || type === 'stopped') {
      runStatusTimer = setTimeout(() => {
        runStatusTimer = undefined;

        lastRun.value = null;
      }, TOAST_LIFE);
    }
  }
);

const simulationSettingsDisabled = vue.computed<boolean>(() => {
  return simulationStatus.value !== locSedApi.SedInstanceStatus.IDLE;
});

// Our simulation settings, as they were when we were created, so that they can be reset (see
// onResetSimulationSettings()), and whether they have been changed since.
// Note: our simulation settings are edited by SimulationPropertyEditor, which reads them when it gets created, so we
//       recreate it (by changing its key) when we reset them.

interface SimulationSettings {
  initialTime: number;
  outputStartTime: number;
  outputEndTime: number;
  numberOfSteps: number;
}

const currentSimulationSettings = (timeCourse: locApi.SedUniformTimeCourse): SimulationSettings => {
  return {
    initialTime: timeCourse.initialTime(),
    outputStartTime: timeCourse.outputStartTime(),
    outputEndTime: timeCourse.outputEndTime(),
    numberOfSteps: timeCourse.numberOfSteps()
  };
};

const initialSimulationSettings = uniformTimeCourse ? currentSimulationSettings(uniformTimeCourse) : null;
const simulationSettingsChanged = vue.ref<boolean>(false);
const simulationSettingsKey = vue.ref<number>(0);

const onSimulationSettingsUpdated = (): void => {
  if (!uniformTimeCourse || !initialSimulationSettings) {
    return;
  }

  const settings = currentSimulationSettings(uniformTimeCourse);

  simulationSettingsChanged.value = (Object.keys(settings) as (keyof SimulationSettings)[]).some(
    (key) => settings[key] !== initialSimulationSettings[key]
  );
};

// Note: our reset button gets disabled once our simulation settings have been reset, so if it had the keyboard focus
//       (i.e. it was used with the keyboard, since a toolbar button doesn't get the keyboard focus when clicked, see
//       ToolbarButtonWidget.vue), then we give it to our first simulation setting, which would otherwise be lost.

const sidePanelRef = vue.useTemplateRef<HTMLElement>('sidePanelRef');

const onResetSimulationSettings = (event: MouseEvent): void => {
  if (!uniformTimeCourse || !initialSimulationSettings || simulationSettingsDisabled.value) {
    return;
  }

  const resetButtonHadFocus =
    event.currentTarget instanceof HTMLElement && event.currentTarget === window.document.activeElement;

  uniformTimeCourse.setInitialTime(initialSimulationSettings.initialTime);
  uniformTimeCourse.setOutputStartTime(initialSimulationSettings.outputStartTime);
  uniformTimeCourse.setOutputEndTime(initialSimulationSettings.outputEndTime);
  uniformTimeCourse.setNumberOfSteps(initialSimulationSettings.numberOfSteps);

  simulationSettingsChanged.value = false;

  ++simulationSettingsKey.value;

  if (resetButtonHadFocus) {
    void vue.nextTick().then(() => {
      sidePanelRef.value?.querySelector<HTMLElement>('.property-editor input')?.focus();
    });
  }
};

// The delay between two output points of a run, which can be used to slow down a run (e.g., to watch its results being
// plotted progressively) and which can be changed while running. It is set using a wheel, but our delays are round
// numbers, i.e. no delay, and then 1 to 9 times a power of ten, from 1 µs to 1 s (i.e. 1 to 9 µs, 10 to 90 µs, ..., 100
// to 900 ms, and 1 s). Each decade takes up (roughly) a sixth of our wheel, so that very short delays (useful for runs
// with many output points), as well as long ones (useful for runs with few output points, e.g., to go through them one
// by one), can easily be set, and starts with a major step (i.e. 1 µs, 10 µs, 100 µs, 1 ms, 10 ms, 100 ms, and 1 s), so
// that it is easy to see on our wheel.
// Note: our delays are in microseconds, but libOpenCOR expects them in milliseconds.

const DELAY_DECADES = [1, 10, 100, 1000, 10000, 100000];
const DELAYS = [
  0,
  ...DELAY_DECADES.flatMap((decade) => Array.from({ length: 9 }, (_, i) => decade * (i + 1))),
  1000000
];
const DELAY_STEPS = DELAYS.length - 1;
const DELAY_MAJOR_STEPS = DELAYS.flatMap((delay, index) =>
  [...DELAY_DECADES, 1000000].includes(delay) ? [index] : []
);

const delayPosition = vue.ref<number>(0);
const delay = vue.computed<number>(() => DELAYS[Math.round(DELAY_STEPS * delayPosition.value)] ?? 0);
const delayText = vue.computed<string>(() => {
  if (delay.value === 0) {
    return 'None';
  }

  if (delay.value < 1000) {
    return `${delay.value} µs`;
  }

  return delay.value < 1000000 ? `${delay.value / 1000} ms` : `${delay.value / 1000000} s`;
});

// Whether a delay was used at some point during our current (or last) run, be it from its start or because a delay was
// set while it was running or paused.
// Note: the time reported for a run excludes the time spent waiting for our delay, but a delay still slows down the
//       computation itself (each output point is computed after the CPU was given up for the duration of our delay, so
//       caches get cold, the thread may resume on another core, etc.), hence we let people know when a delay was used.

let runDelayed = false;

vue.watch(delay, (newDelay: number) => {
  instance?.setDelay(newDelay / 1000);

  if (newDelay !== 0 && simulationStatus.value !== locSedApi.SedInstanceStatus.IDLE) {
    runDelayed = true;
  }
});

// Whether our delay has been wrapped to another line of our toolbar (see the template above).
// Note: our separator is made invisible rather than removed, so that hiding it doesn't change our toolbar's layout
//       (which could otherwise unwrap our delay, show our separator again, wrap our delay again, and so on).

const toolbarStartRef = vue.useTemplateRef<HTMLElement>('toolbarStartRef');
const delayRef = vue.useTemplateRef<HTMLElement>('delayRef');
const delayWrapped = vue.ref<boolean>(false);

vueusecore.useResizeObserver(toolbarStartRef, () => {
  const firstElement = toolbarStartRef.value?.firstElementChild as HTMLElement | null | undefined;

  delayWrapped.value = !!firstElement && !!delayRef.value && delayRef.value.offsetTop > firstElement.offsetTop;
});

// Whether we have some simulation data, i.e. whether a simulation has been run and its data hasn't been cleared since
// (see onClearSimulationData()).
// Note: our simulation data is that of our instance, which we cannot clear, so we just stop plotting it (see
//       updatePlot()) until our simulation is run again.

const hasSimulationData = vue.ref<boolean>(false);

// Note: our clear button gets disabled once our simulation data has been cleared, so if it had the keyboard focus (see
//       onResetSimulationSettings()), then we give it to our run button, which would otherwise be lost.

const onClearSimulationData = (event: MouseEvent): void => {
  if (isFinishing.value || simulationStatus.value !== locSedApi.SedInstanceStatus.IDLE) {
    return;
  }

  const clearButtonHadFocus =
    event.currentTarget instanceof HTMLElement && event.currentTarget === window.document.activeElement;

  hasSimulationData.value = false;
  lastRun.value = null;

  updatePlot();

  if (clearButtonHadFocus) {
    runPauseButtonRef.value?.$el?.focus();
  }
};

const runAborted = vue.ref(false);
let cancelRunPolling: (() => void) | undefined;
let progressResetTimer: ReturnType<typeof setTimeout> | undefined;
const appendTarget = vueCommon.useAppendTarget(rootRef as unknown as vue.Ref<HTMLElement | null>);

if (instanceTask) {
  vueCommon.populateParameters(parameters, instanceTask);
}

// The simulation data information of our X and Y parameters (see locCommon.simulationDataInfoLookup()).

const simulationDataInfo = locCommon.simulationDataInfoLookup();

const xInfo = vue.computed<locCommon.SimulationDataInfo>(() => {
  return instanceTask ? simulationDataInfo(instanceTask, xParameter.value) : locCommon.NoSimulationDataInfo;
});

const yInfo = vue.computed<locCommon.SimulationDataInfo>(() => {
  return instanceTask ? simulationDataInfo(instanceTask, yParameter.value) : locCommon.NoSimulationDataInfo;
});

// Our live data, i.e. the data that we have retrieved so far while a simulation is running.
// Note: while a simulation is running, we only retrieve the data that has been computed since our last update (rather
//       than all of it every time) and store it in some buffers, which we then plot using views of them (so no copy is
//       involved, while only providing GraphPanelWidget with the data that we have retrieved so far). Also, libOpenCOR
//       counts a step as completed just before storing its results, so the last point that we retrieved may not have
//       been stored at the time, which is why we always retrieve it again.

interface LiveData {
  task: locSedApi.SedInstanceTask;
  xInfo: locCommon.SimulationDataInfo;
  yInfo: locCommon.SimulationDataInfo;
  x: Float64Array;
  y: Float64Array;
  size: number;
}

let liveData: LiveData | null = null;

const retrieveLiveData = (task: locSedApi.SedInstanceTask, dataSize: number): LiveData => {
  // (Re)create our buffers if needed (e.g., at the start of a simulation run or if the X or Y parameter has changed) or
  // grow them if they are too small.

  if (!liveData || liveData.task !== task || liveData.xInfo !== xInfo.value || liveData.yInfo !== yInfo.value) {
    const capacity = Math.max(dataSize, (uniformTimeCourse?.numberOfSteps() ?? 0) + 1);

    liveData = {
      task,
      xInfo: xInfo.value,
      yInfo: yInfo.value,
      x: new Float64Array(capacity),
      y: new Float64Array(capacity),
      size: 0
    };
  } else if (dataSize > liveData.x.length) {
    const x = new Float64Array(dataSize);
    const y = new Float64Array(dataSize);

    x.set(liveData.x);
    y.set(liveData.y);

    liveData.x = x;
    liveData.y = y;
  }

  // Retrieve the data that has been computed since our last update (as well as our last point, see above).

  const start = Math.max(0, liveData.size - 1);

  if (dataSize > start) {
    const x = locCommon.simulationDataValue(task, liveData.xInfo, start, dataSize).data;
    const y = locCommon.simulationDataValue(task, liveData.yInfo, start, dataSize).data;

    liveData.x.set(x, start);
    liveData.y.set(y, start);

    liveData.size = Math.max(liveData.size, start + Math.min(x.length, y.length));
  }

  return liveData;
};

const updatePlot = (dataSize: number = 0): void => {
  if (!instanceTask) {
    data.value = {
      traces: []
    };

    return;
  }

  // Specify the range of the X and Y axes if they are the variable of integration. Otherwise, leave the range undefined
  // so that GraphPanelWidget can automatically determine the range based on the data.

  const xAxisRange: [number, number] | undefined =
    uniformTimeCourse && xInfo.value.type === locCommon.SimulationDataInfoType.VOI
      ? [uniformTimeCourse.outputStartTime(), uniformTimeCourse.outputEndTime()]
      : undefined;

  const yAxisRange: [number, number] | undefined =
    uniformTimeCourse && yInfo.value.type === locCommon.SimulationDataInfoType.VOI
      ? [uniformTimeCourse.outputStartTime(), uniformTimeCourse.outputEndTime()]
      : undefined;

  // Retrieve the data for the selected X and Y parameters and update the plot.
  // Note: while a simulation is running (i.e. dataSize > 0), we use our live data (see retrieveLiveData()). Otherwise,
  //       we retrieve all the data. With the C++ version of libOpenCOR, that data is a copy that we own, so we can use
  //       it as is. With the WASM version of libOpenCOR, that data is a view of the WASM heap, so we need to copy it.

  let xData: Float64Array;
  let yData: Float64Array;

  if (dataSize > 0) {
    const live = retrieveLiveData(instanceTask, dataSize);

    xData = live.x.subarray(0, live.size);
    yData = live.y.subarray(0, live.size);
  } else {
    liveData = null;

    const ownData = (values: Float64Array): Float64Array => {
      return locApi.cppVersion() ? values : values.slice();
    };

    // Note: we don't plot any data if our simulation data has been cleared (see onClearSimulationData()).

    xData = hasSimulationData.value
      ? ownData(locCommon.simulationDataValue(instanceTask, xInfo.value).data)
      : common.EMPTY_FLOAT64_ARRAY;
    yData = hasSimulationData.value
      ? ownData(locCommon.simulationDataValue(instanceTask, yInfo.value).data)
      : common.EMPTY_FLOAT64_ARRAY;
  }

  data.value = {
    xAxis: {
      title: common.escapeHtml(xParameter.value),
      range: xAxisRange
    },
    yAxis: {
      title: common.escapeHtml(yParameter.value),
      range: yAxisRange
    },
    traces: [
      {
        name: vueCommon.traceName(undefined, xParameter.value, yParameter.value),
        xValue: xParameter.value,
        x: xData,
        yValue: yParameter.value,
        y: yData,
        line: { color: colors.DEFAULT_COLOR }
      }
    ]
  };
};

// Whether we are the currently active view, for keyboard shortcut handling (see useOpenCORKeyStroke() below) and live
// plotting (see plotLiveRun() below).

let isActiveView = true;

// The number of data points that have been computed, given the progress of our simulation.

const computedDataSize = (progress: number): number => {
  return Math.round(progress * (uniformTimeCourse?.numberOfSteps() ?? 0)) + 1;
};

// Plot our simulation while it is running, i.e. plot the data that has been computed so far every frame.
// Note #1: we use requestAnimationFrame() rather than a timer, since a timer isn't in step with frames, meaning that
//          some frames wouldn't get any new data and our trace would therefore grow in chunks rather than smoothly.
//          Retrieving the progress of our simulation and its new data is cheap (with both the C++ and WASM versions of
//          libOpenCOR, the former being called directly from our preload script, i.e. without any IPC) and our plot
//          only processes the new data (see retrieveLiveData()), so doing this every frame is fine.
// Note #2: we only plot while our simulation is running, i.e. not while it is paused (since no new data is computed
//          then), and while we are the active view (since our plot cannot be seen otherwise). Otherwise, our loop stops
//          and gets resumed once our simulation is running again (see the watcher below) or once we are the active view
//          again (see onActivated() below), at which point we plot all the data computed in the meantime.
// Note #3: our loop gets stopped (see stopLivePlotting()) when our run is over (in which case our results get plotted
//          by onRunPause(), unless our run was stopped or failed, in which case our plot is kept as is), when a new run
//          is started, and when we get unmounted. A frame that has already been requested then does nothing since our
//          live run is gone.
// Note #4: retrieving the progress of our simulation or its data may fail (e.g., if libOpenCOR throws an exception), in
//          which case we stop plotting our simulation (and let waitWhileRunning() report the error, if any, see
//          onRunPause()).

interface LiveRun {
  instance: locSedApi.SedInstance;
  dataSize: number;
}

let liveRun: LiveRun | null = null;
let livePlottingFrame: number | undefined;

const stopLivePlotting = (): void => {
  liveRun = null;

  if (livePlottingFrame !== undefined) {
    cancelAnimationFrame(livePlottingFrame);

    livePlottingFrame = undefined;
  }
};

const plotLiveRun = (): void => {
  livePlottingFrame = undefined;

  const run = liveRun;

  if (!run || !isActiveView || simulationStatus.value !== locSedApi.SedInstanceStatus.RUNNING) {
    return;
  }

  livePlottingFrame = requestAnimationFrame(plotLiveRun);

  try {
    const progress = run.instance.progress();

    if (progress <= 0) {
      return;
    }

    const dataSize = computedDataSize(progress);

    if (dataSize !== run.dataSize) {
      run.dataSize = dataSize;

      updatePlot(dataSize);
    }
  } catch (error: unknown) {
    stopLivePlotting();

    console.error('OpenCOR: an error occurred while plotting a simulation run:', error);
  }
};

const resumeLivePlotting = (): void => {
  if (
    liveRun &&
    livePlottingFrame === undefined &&
    isActiveView &&
    simulationStatus.value === locSedApi.SedInstanceStatus.RUNNING
  ) {
    livePlottingFrame = requestAnimationFrame(plotLiveRun);
  }
};

const startLivePlotting = (sedInstance: locSedApi.SedInstance): void => {
  stopLivePlotting();

  liveRun = {
    instance: sedInstance,
    dataSize: 0
  };

  resumeLivePlotting();
};

vue.watch(simulationStatus, resumeLivePlotting);

// Update the plot after the X or Y parameter has changed.
// Note #1: while a simulation is running or paused, only part of its data has been computed (the rest is either zeros
//          or the data of a previous run), so we only plot the data that has been computed so far (as we do while
//          running, see plotLiveRun()).
// Note #2: retrieving the progress of our simulation may fail (e.g., if libOpenCOR throws an exception while a failed
//          run is being stopped, see onRunPause()), in which case we plot all of our data, as if our simulation was
//          idle.

const onParameterChange = (): void => {
  if (instance && simulationStatus.value !== locSedApi.SedInstanceStatus.IDLE) {
    let progress: number | undefined;

    try {
      progress = instance.progress();
    } catch {
      progress = undefined;
    }

    if (progress !== undefined) {
      updatePlot(computedDataSize(progress));

      return;
    }
  }

  updatePlot();
};

// Stop the given instance and wait for it to be idle, but only for up to STOP_RUN_TIMEOUT since it may never be (e.g.,
// if it cannot be stopped after a run error), and return whether it is idle.
// Note: this throws if stopping the instance or retrieving its status fails (e.g., if libOpenCOR throws an exception).

const stopRunAndWait = async (sedInstance: locSedApi.SedInstance): Promise<boolean> => {
  sedInstance.stopRun();

  const { promise, cancel } = vueCommon.waitWhileRunning(sedInstance);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;

    cancel();
  }, STOP_RUN_TIMEOUT);

  try {
    await promise;
  } finally {
    clearTimeout(timer);
  }

  return !timedOut;
};

// Release our instance (once it is idle) and our document.
// Note: an instance must not be released while it is running, hence we stop it and wait for it to be idle first. If it
//       is still not idle after a while (see stopRunAndWait()), then we don't release it (i.e. we leak it rather than
//       release it while it is running, and rather than keep waiting on it forever).

let isUnmounted = false;
let isWaitingOnRun = false;

const releaseResources = async (): Promise<void> => {
  // Note: we always release our document, even if something goes wrong with our instance (e.g., if libOpenCOR throws an
  //       exception while we wait for it to be idle, or if it cannot be stopped) since we would otherwise leak it.

  try {
    if (instance) {
      if (instance.status() !== locSedApi.SedInstanceStatus.IDLE && !(await stopRunAndWait(instance))) {
        console.error('OpenCOR: a simulation instance could not be stopped, so it could not be released.');

        return;
      }

      instance.release();
    }
  } catch (error: unknown) {
    console.error('OpenCOR: an error occurred while releasing a simulation instance:', common.formatError(error));
  } finally {
    document.release();
  }
};

// Copy the contents of our console, as plain text, to the clipboard, so that they can easily be included in an issue
// report, for instance.
// Note #1: our console uses non-breaking spaces to indent its messages, so we replace them with normal spaces.
// Note #2: our console may change while our copy button lets people know whether it was copied (e.g., if it gets
//          cleared or if a simulation run reports something), in which case we reset our copy button since its feedback
//          would no longer be about our (current) console.

const copyToClipboard = vueCommon.useCopyToClipboard();

const copyConsole = (): void => {
  // biome-ignore lint/performance/useDomNodeTextContent: we need the rendered text (e.g., <br /> as a line break)
  void copyToClipboard.copy((editorRef.value?.innerText ?? '').replace(/\u00a0/g, ' '));
};

vue.watch(consoleEntries, () => {
  copyToClipboard.reset();
});

// Clear our console, i.e. only keep its header (i.e. the path of our file).
// Note: the status of our last run may refer to our console (i.e. if our simulation has issues or has failed), in which
//       case we also hide it since our console doesn't contain the details of our last run anymore.

const clearConsole = (): void => {
  consoleEntries.splice(0);

  if (lastRun.value?.outcome === 'issues' || lastRun.value?.outcome === 'failed') {
    lastRun.value = null;
  }
};

// A helper function to scroll our console to the bottom.

const scrollConsoleToBottom = (): void => {
  void vue.nextTick().then(() => {
    editorRef.value?.scrollTo({ top: editorRef.value.scrollHeight });
  });
};

// The issues of our current (or last) run, i.e. the errors and issues that we report in our console (see
// addConsoleError() and addConsoleIssues()), which we show instead of our plot if our run failed while we are in
// simulation-only mode, i.e. while our console is not shown (see our template).

const runIssues = vue.shallowRef<locApi.Issue[]>([]);

const runIssuesShown = vue.computed<boolean>(() => {
  return simulationOnly.value && lastRun.value?.outcome === 'failed' && runIssues.value.length > 0;
});

// A helper function to report an error in our console.

const addConsoleError = (error: unknown): void => {
  const description = common.escapeHtml(common.formatMessage(common.formatError(error)));

  addConsoleEntry(`<span style="color: ${colors.REVERTED_PALETTE.Red};"><strong>Error:</strong> ${description}</span>`);

  runIssues.value = [...runIssues.value, { type: locApi.IssueType.ERROR, description }];

  scrollConsoleToBottom();
};

// A helper function to report the given issues (of our instance) in our console.

const addConsoleIssues = (issues: locApi.Issue[]): void => {
  issues.forEach((issue: locApi.Issue) => {
    const color =
      issue.type === locApi.IssueType.ERROR
        ? colors.REVERTED_PALETTE.Red
        : issue.type === locApi.IssueType.WARNING
          ? colors.REVERTED_PALETTE.Orange
          : colors.REVERTED_PALETTE.Blue;
    const issueType =
      issue.type === locApi.IssueType.ERROR ? 'Error' : issue.type === locApi.IssueType.WARNING ? 'Warning' : 'Info';
    const issueDescription = common.sanitiseHtml(issue.description.replace('Task | ', ''));

    addConsoleEntry(`<span style="color: ${color};"><strong>${issueType}:</strong> ${issueDescription}</span>`);
  });

  runIssues.value = [
    ...runIssues.value,
    ...issues.map((issue: locApi.Issue) => {
      return { type: issue.type, description: issue.description.replace('Task | ', '') };
    })
  ];

  scrollConsoleToBottom();
};

// Event handlers.

const onRunPause = async (): Promise<void> => {
  // Make sure that we have an instance (we don't if our document has issues) and that our previous run, if any, is not
  // finishing (see isFinishing).

  if (!instance || isFinishing.value) {
    return;
  }

  // Retrieve the status of our simulation.
  // Note: this may fail (e.g., if libOpenCOR throws an exception, see the handling of a run error below), in which case
  //       we report the error rather than let it go unnoticed.

  let status: locSedApi.SedInstanceStatus;

  try {
    status = instance.status();
  } catch (error: unknown) {
    addConsoleError(error);

    return;
  }

  // Stop our simulation if it is running (or paused) while we are not waiting on it, i.e. if it could not be stopped
  // after a run error (see Note #4 of the handling of a run error below). Our UI then considers our simulation as idle,
  // i.e. people want to start a new run, which we do once our simulation has been stopped. Otherwise, we would, for
  // instance, pause our simulation, with nothing waiting on it (i.e. our UI would remain paused).
  // Note: as for a run error, we consider our run as finishing while we wait for our simulation to be idle (see Note #3
  //       of the handling of a run error below), and we let people know if it still cannot be stopped.

  if (status !== locSedApi.SedInstanceStatus.IDLE && !isWaitingOnRun) {
    const runPauseButtonHadFocus = runPauseButtonRef.value?.$el === window.document.activeElement;
    let simulationStopped = false;

    isFinishing.value = true;
    isWaitingOnRun = true;

    try {
      simulationStopped = await stopRunAndWait(instance);
    } catch {
      // Our instance cannot be relied upon, so there is nothing more that we can do, except let people know (see
      // below).
    } finally {
      isWaitingOnRun = false;
    }

    if (isUnmounted) {
      await releaseResources();

      return;
    }

    isFinishing.value = false;

    if (runPauseButtonHadFocus) {
      void focusRunPauseButton();
    }

    if (!simulationStopped) {
      markRunAsFailed();

      addConsoleError('the simulation could not be stopped');

      return;
    }

    status = locSedApi.SedInstanceStatus.IDLE;
  }

  switch (status) {
    case locSedApi.SedInstanceStatus.RUNNING:
      // Pause the simulation.

      instance.pauseRun();

      simulationStatus.value = locSedApi.SedInstanceStatus.PAUSED;

      break;
    case locSedApi.SedInstanceStatus.PAUSED:
      // Resume the simulation.

      instance.resumeRun();

      simulationStatus.value = locSedApi.SedInstanceStatus.RUNNING;

      break;
    default: {
      // locSedApi.SedInstanceStatus.IDLE.

      // Make sure that we are not still waiting on our previous run, if any.
      // Note: our instance may be idle before waitWhileRunning() has noticed it (it polls our instance), in which case
      //       starting a new run would have our previous run (which is still waiting) also wait on our new run, and
      //       then report its outcome too.

      if (isWaitingOnRun) {
        return;
      }

      // Commit the value that is being edited in one of our simulation settings, if any, so that our simulation is run
      // with it.
      // Note #1: our simulation settings only commit their value when they lose the focus (or when Enter is pressed).
      //          Our Run/Pause button takes care of this when it is pressed (see ToolbarButtonWidget.vue), but not when
      //          our run is started using F9, in which case our simulation would otherwise be run with the previous
      //          value, and the new value would get committed later on (e.g., while our simulation is running).
      // Note #2: we only do this for our simulation settings (see PropertyEditor.vue), i.e. not for our other input
      //          fields (e.g., the X and Y axis selects of our plot), since those commit their value as it is typed and
      //          remain enabled while our simulation is running, so they would only lose the keyboard focus.
      // Note #3: we give the keyboard focus back to our simulation setting once our run is over (see
      //          focusSettingBlurredForRun()).

      const activeElement = window.document.activeElement;

      settingBlurredForRun = null;

      if (
        activeElement instanceof HTMLElement &&
        activeElement.matches('.property-editor input') &&
        rootRef.value?.contains(activeElement)
      ) {
        settingBlurredForRun = activeElement;

        activeElement.blur();
      }

      // Stop plotting our previous run, if any, and reset our abort flag, our live data, the outcome (and issues) of
      // our last run, and whether our Stop button had the keyboard focus.
      // Note: our live data is normally reset at the end of a simulation run (see updatePlot()), but not if the run was
      //       aborted or failed, in which case we would otherwise end up plotting (some of) the data of that run.

      stopLivePlotting();

      runAborted.value = false;
      liveData = null;
      lastRun.value = null;
      runIssues.value = [];
      stopButtonHadFocus = false;

      // Cancel the reset of our progress bar by our previous run, if any, so that it doesn't reset the progress bar of
      // our new run, and reset it ourselves (in case our new run fails to start).

      clearTimeout(progressResetTimer);

      progressResetTimer = undefined;
      progress.value = 0;

      // Start the simulation.
      // Note: our simulation may fail to start (e.g., if its settings are not valid), in which case we consider our run
      //       as having failed and we report why, i.e. the issues of our instance, if any, or the error thrown by
      //       libOpenCOR, if any. Otherwise, the status of our previous run (which we have just reset) would disappear
      //       without any explanation.

      try {
        runDelayed = delay.value !== 0;

        if (!instance.startRun()) {
          const instanceIssues = instance.hasIssues() ? instance.issues() : [];

          simulationStatus.value = locSedApi.SedInstanceStatus.IDLE;

          markRunAsFailed();

          if (instanceIssues.length) {
            addConsoleIssues(instanceIssues);
          } else {
            addConsoleError('the simulation could not be started');
          }

          void focusSettingBlurredForRun();

          return;
        }
      } catch (error: unknown) {
        simulationStatus.value = locSedApi.SedInstanceStatus.IDLE;

        markRunAsFailed();

        addConsoleError(error);

        void focusSettingBlurredForRun();

        return;
      }

      // Our simulation has been started, so we have some simulation data (again).

      hasSimulationData.value = true;

      // Retrieve the status of our simulation.
      // Note: this may fail (e.g., if libOpenCOR throws an exception), in which case we consider our simulation as
      //       running since it has been started, and let waitWhileRunning() retrieve its status (and the error get
      //       reported if its status still cannot be retrieved, see the handling of a run error below).

      try {
        simulationStatus.value = instance.status();
      } catch {
        simulationStatus.value = locSedApi.SedInstanceStatus.RUNNING;
      }

      // Wait for the simulation to finish, handling pause/resume cycles asynchronously so that the UI remains
      // responsive, and plot it while it is running (see plotLiveRun()).
      // Note: waitWhileRunning() polls our instance, so we only use it to keep track of the status and progress of our
      //       simulation, and of when it is over, not to plot it (since its polling isn't in step with frames).

      let runIsOver = false;

      const { promise: runPromise, cancel: runCancel } = vueCommon.waitWhileRunning(
        instance,
        (newProgress: number) => {
          // Update the progress bar, unless our run is over, in which case we take care of it (see below), i.e. we
          // ignore the (delayed) reset of the progress bar by waitWhileRunning(), which could otherwise reset the
          // progress bar of our next run.

          if (!runIsOver) {
            progress.value = newProgress;
          }
        },
        (status) => {
          simulationStatus.value = status;
        },
        runAborted
      );

      // We keep the cancel function so that, on unmount, we can stop polling, i.e. stop waiting on our run and release
      // our resources (see below).
      // Note: the delayed reset of our progress bar by waitWhileRunning() is not cancelled on unmount since our cancel
      //       function is forgotten as soon as our run is over, but it is ignored anyway (see runIsOver above).

      cancelRunPolling = runCancel;

      isWaitingOnRun = true;

      startLivePlotting(instance);

      let runError: unknown = null;

      try {
        await runPromise;
      } catch (error: unknown) {
        runError = error;
      } finally {
        stopLivePlotting();

        runIsOver = true;
        isWaitingOnRun = false;

        cancelRunPolling = undefined;
      }

      // Release our resources if we got unmounted while the simulation was running (see onUnmounted() below).

      if (isUnmounted) {
        await releaseResources();

        return;
      }

      // Handle any error that occurred while waiting for the simulation to finish (e.g., if libOpenCOR threw an
      // exception), in which case we cannot rely on our instance anymore.
      // Note #1: we only know that we couldn't retrieve the status (or progress) of the simulation, which may therefore
      //          still be running (or be paused). So, we try to stop it and wait for it to be idle. Otherwise, our next
      //          run would, for instance, end up pausing the simulation rather than starting a new one (see the RUNNING
      //          case above). If this fails too, then there is nothing more that we can do.
      // Note #2: the run is over either way, so we reset our progress bar and live data, but we keep our plot as is (as
      //          when a run is aborted) so that the user can see how far the simulation went.
      // Note #3: we consider our run as finishing while we wait for our instance to be idle, so that our Run/Pause
      //          button (and its F9 shortcut) cannot, in the meantime, start a new run, which we would otherwise end up
      //          waiting for and then reporting as having failed, and so that our Stop button cannot be used to stop
      //          our instance again.
      // Note #4: our instance may never be idle (e.g., if it cannot be stopped), in which case our Run/Pause button
      //          would remain disabled for good, so we only wait for so long. We then let people know that our
      //          simulation could not be stopped since it may still be running (or be paused), in which case we try to
      //          stop it again when people next try to start a new run (see the beginning of onRunPause()). We do the
      //          same if stopping our simulation (or retrieving its status) fails since we cannot then know whether it
      //          has been stopped.
      // Note #5: our Stop button gets disabled (see Note #3) before our simulation status is set to idle, i.e. before
      //          we would normally know whether it had the keyboard focus (see stopButtonHadFocus), hence we check it
      //          here.

      let runPauseButtonHadFocus = false;

      if (runError) {
        runPauseButtonHadFocus = runPauseButtonRef.value?.$el === window.document.activeElement;
        stopButtonHadFocus ||= stopButtonRef.value?.$el === window.document.activeElement;

        isFinishing.value = true;
        isWaitingOnRun = true;

        let simulationMayNotBeStopped = false;

        try {
          simulationMayNotBeStopped = !(await stopRunAndWait(instance));
        } catch {
          // Our instance cannot be relied upon anymore, so there is nothing more that we can do, except let people know
          // (see Note #4).

          simulationMayNotBeStopped = true;
        } finally {
          isWaitingOnRun = false;
        }

        if (isUnmounted) {
          await releaseResources();

          return;
        }

        isFinishing.value = false;
        simulationStatus.value = locSedApi.SedInstanceStatus.IDLE;
        progress.value = 0;
        liveData = null;
        lastRun.value = { outcome: 'failed' };

        addConsoleError(runError);

        if (simulationMayNotBeStopped) {
          addConsoleError('the simulation could not be stopped');
        }

        if (runPauseButtonHadFocus || stopButtonHadFocus) {
          void focusRunPauseButton();
        }

        void focusSettingBlurredForRun();

        return;
      }

      // Let people see that our simulation has completed (i.e. that its progress is 100%) before we retrieve and plot
      // its results, which may take a while (e.g., for a long simulation) and during which our UI cannot be updated.
      // Note: we wait for our UI to be painted with a progress of 100%. We also need to be told if we get unmounted in
      //       the meantime, in which case our resources have to be released by us (see onUnmounted() below).

      if (!runAborted.value) {
        runPauseButtonHadFocus = runPauseButtonRef.value?.$el === window.document.activeElement;
        isFinishing.value = true;
        progress.value = 100;
        isWaitingOnRun = true;

        await common.waitForNextPaint();

        isWaitingOnRun = false;

        if (isUnmounted) {
          await releaseResources();

          return;
        }
      }

      // Retrieve and report the outcome of our simulation, and plot its results.
      // Note: this may fail (e.g., if libOpenCOR throws an exception), in which case we report the error, and still
      //       finish our run (see below), so that a new run can be started.

      try {
        // Update the console with any issues that occurred during the simulation, or display the simulation time if it
        // completed successfully.
        // Note: a simulation that was stopped may also have issues, in which case it is considered as having failed if
        //       one of them is an error, and as having been stopped otherwise.

        if (instance.hasIssues()) {
          const instanceIssues = instance.issues();

          lastRun.value = {
            outcome: instanceIssues.some((issue: locApi.Issue) => issue.type === locApi.IssueType.ERROR)
              ? 'failed'
              : runAborted.value
                ? 'stopped'
                : 'issues'
          };

          addConsoleIssues(instanceIssues);
        } else {
          const simulationTime = instance.waitForRun();

          lastRun.value = runAborted.value
            ? { outcome: 'stopped' }
            : { outcome: 'completed', time: simulationTime, delayed: runDelayed };

          addConsoleEntry(
            `<strong>Simulation time:</strong> <span style="color: ${colors.REVERTED_PALETTE.Blue};">${common.formatTime(simulationTime)}</span>${runDelayed ? ' (with a delay, which slows down the simulation even when excluded)' : ''}`
          );
        }

        if (runAborted.value) {
          // Reset the progress bar after a short delay (mimicking the normal end of a simulation).

          progressResetTimer = setTimeout(() => {
            progressResetTimer = undefined;

            progress.value = 0;
          }, MEDIUM_DELAY);
        } else {
          updatePlot();
        }
      } catch (error: unknown) {
        // Reset our live data and, if our run was aborted (i.e. it is not finishing), our progress bar (otherwise, it
        // gets reset below).

        liveData = null;

        if (!isFinishing.value) {
          progress.value = 0;
        }

        lastRun.value = { outcome: 'failed' };

        addConsoleError(error);
      }

      // Our run is over and its results, if any, have been plotted, so reset our progress bar after a short delay, so
      // that people can see that our simulation has completed.
      // Note: our plot gets rendered after our UI has been updated, which may also take a while, so we wait for it to
      //       be rendered before starting our delay (otherwise our delay may be over before our UI gets rendered
      //       again).

      if (isFinishing.value) {
        await common.waitForNextPaint();

        if (isUnmounted) {
          return;
        }

        isFinishing.value = false;

        // Give the keyboard focus (back) to our Run/Pause button if it or our Stop button had it before it got disabled
        // (and therefore lost it).

        if (runPauseButtonHadFocus || stopButtonHadFocus) {
          await focusRunPauseButton();

          if (isUnmounted) {
            return;
          }
        }

        progressResetTimer = setTimeout(() => {
          progressResetTimer = undefined;

          progress.value = 0;
        }, MEDIUM_DELAY);
      } else if (stopButtonHadFocus) {
        // Our run was stopped, so give the keyboard focus to our Run/Pause button if our Stop button had it before it
        // got disabled (and therefore lost it).

        void focusRunPauseButton();
      }

      // Give the keyboard focus back to the simulation setting that was being edited when our run was started using F9,
      // if any (and if the keyboard focus hasn't been given to our Run/Pause button above).

      void focusSettingBlurredForRun();

      scrollConsoleToBottom();
    }
  }
};

const onStop = (): void => {
  runAborted.value = true;

  instance?.stopRun();

  // Note: the simulation status will be updated by the next poll cycle of waitWhileRunning(), i.e. once our simulation
  //       is actually idle. Setting it here would have our Run/Pause button say "Run" while pressing it would still
  //       pause our (not yet stopped) simulation.
};

// Initialise the plot on mount.

vue.onMounted(() => {
  updatePlot();
});

// Stop polling and plotting our simulation run, if any, cancel our pending timers (progress reset and run status), and
// release our resources (unless a simulation run is still waiting on our instance, see below).

vue.onUnmounted(() => {
  isUnmounted = true;

  cancelRunPolling?.();
  stopLivePlotting();

  clearTimeout(progressResetTimer);
  clearTimeout(runStatusTimer);
  clearTimeout(runStatusAnnouncementTimer);

  // Release our resources, unless a simulation run is still waiting on our instance, in which case they will be
  // released by that simulation run once it is done with our instance.

  if (!isWaitingOnRun) {
    releaseResources();
  }
});

// Track whether the view is the currently active view (see isActiveView).

vue.onActivated(() => {
  isActiveView = true;

  resumeLivePlotting();
});

vue.onDeactivated(() => {
  isActiveView = false;
});

// Keyboard shortcuts.

useOpenCORKeyStroke((event: KeyboardEvent) => {
  if (!isActiveView) {
    return;
  }

  if (
    props.isActiveFile &&
    issues.length === 0 &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.metaKey &&
    event.code === 'F9'
  ) {
    event.preventDefault();

    onRunPause();
  }
});
</script>

<style scoped>
/**
 * Toolbar, which doesn't wrap its start and end parts (unlike a PrimeVue toolbar), since it is our start part that
 * wraps its contents when there is not enough room for them on one line (see the template above). Otherwise, our end
 * part would get its own line (even when empty) as soon as our start part needs the whole width of our toolbar.
 */

.standard-view > .p-toolbar {
  flex-wrap: nowrap;
}

/**
 * Delay wheel, with its label and its value, the latter being just wide enough for its longest values (e.g., "100 µs"
 * or "900 ms"), so that our toolbar doesn't move when our delay changes, while still fitting on a narrow phone.
 */

.delay {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  margin-inline: 0.25rem;
  color: var(--p-text-muted-color);
  font-size: 0.8125rem;
}

.delay-value {
  min-width: 3.25rem;
  font-variant-numeric: tabular-nums;
}

/**
 * Console, which always shows a few lines (e.g., when our view is not very tall, like on a phone in landscape mode),
 * and which wraps long lines (e.g., the URL of our file), so that it never needs to be scrolled horizontally.
 */

.console-panel {
  min-height: 6rem;
}

.console {
  overflow-wrap: anywhere;
}

/**
 * Console.
 */

.console-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  padding: 0.25rem 0.375rem 0.125rem 0.75rem;
}
</style>
