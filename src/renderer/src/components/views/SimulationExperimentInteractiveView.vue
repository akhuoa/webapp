<template>
  <div ref="rootRef" class="simulation-experiment-view toolbar-based-view h-full flex flex-col">
    <IssuesView v-if="issues.length" class="m-4 mb-0" style="height: calc(100% - 2rem);" :issues="issues" />
    <template v-else>
      <Toolbar v-if="!simulationOnly" class="shrink-0">
        <template #start>
          <div class="flex items-center gap-1">
            <!--
            Note: our Stop button is only shown while a slow simulation is running (see slowSimulation), i.e. while our
                  run status is shown as running.
            -->
            <ToolbarButtonWidget v-if="slowSimulation" ref="stopButtonRef"
              icon="pi pi-stop-circle"
              accent="danger"
              label="Stop simulation"
              @focus="onStopButtonFocus"
              @click="onStopSimulation"
            />
            <span v-if="runStatus" class="run-status" :class="`run-status-${runStatus.type}`" aria-hidden="true">
              <i :class="runStatus.icon"></i>
              <span>{{ runStatus.label }}</span>
            </span>
          </div>
        </template>
        <template #end>
          <div class="flex gap-1">
            <ToolbarButtonWidget
              icon="pi pi-download"
              label="Export OMEX file"
              @click="onDownloadOmexFile"
            />
            <ToolbarButtonWidget
              icon="pi pi-cog"
              label="Simulation settings"
              @click="settingsVisible = true"
            />
          </div>
        </template>
      </Toolbar>
      <!--
      Note: our run status is announced by assistive technologies through a visually hidden live region (see runStatus),
            which must exist before its contents change for them to get announced and which we also need when our
            toolbar is not shown (i.e. in simulation-only mode).
      -->
      <span class="sr-only" role="status">{{ runStatusAnnouncement }}</span>
      <ProgressBar class="run-progress"
        :class="{ 'run-progress-visible': progressShown && progress > 0, 'run-progress-no-toolbar': simulationOnly }"
        aria-label="Simulation progress"
        :showValue="false"
        :value="progress"
      />
      <div class="grow min-h-0">
        <div class="flex h-full">
          <div v-if="uiJsonEmpty" class="empty-view">
            <i class="pi pi-sliders-h empty-view-icon"></i>
            <p class="empty-view-title">The view needs to be configured.</p>
            <template v-if="!simulationOnly">
              <p class="empty-view-text">Its simulation inputs, simulation data, and plots can be configured in its settings.</p>
              <!--
              Note: like our toolbar buttons (see ToolbarButtonWidget.vue), this button doesn't get the focus when it is
                    clicked, so that it doesn't look focused once our settings dialog has been closed.
              -->
              <Button icon="pi pi-cog" label="Open settings" size="small" @mousedown.prevent @click="settingsVisible = true" />
            </template>
          </div>
          <IssuesView v-else-if="uiJsonIssues.length" class="w-full m-4" :issues="uiJsonIssues">
            <template v-if="!simulationOnly" #footer>
              <Button icon="pi pi-cog" label="Open settings" size="small" @mousedown.prevent @click="settingsVisible = true" />
            </template>
          </IssuesView>
          <Splitter v-else
            class="border-none! rounded-none! grow min-w-0 min-h-0"
            :layout="narrowLayout ? 'vertical' : 'horizontal'"
            @resizeend="onSidePanelResizeEnd"
          >
            <!--
            Note: as in the Standard view, our side panel is stacked above our plots when we use a narrow layout (see
                  narrowLayout), in which case we use a vertical splitter. Our splitter is not remounted when our layout
                  changes, and its panels have the sizes of our current layout (see useSidePanelSplitter()).
            -->
            <SplitterPanel :class="narrowLayout ? 'min-h-24' : 'min-w-56'" :size="sidePanelSizes[0]">
              <ScrollPanel class="h-full">
                <div class="side-panel">
                  <!-- Simulation inputs -->

                  <section class="side-panel-section">
                    <div class="side-panel-header">
                      <h3 class="opencor-section-title opencor-section-title-small">Simulation inputs</h3>
                      <ToolbarButtonWidget :class="{ invisible: allSimulationInputsAtDefaultValues }"
                        icon="pi pi-undo"
                        label="Reset all simulation inputs"
                        small
                        tooltipAlign="end"
                        keepFocus
                        :disabled="allSimulationInputsAtDefaultValues"
                        @click="onResetInputs($event)"
                      />
                    </div>
                    <div ref="simulationInputsRef" class="side-panel-fields side-panel-fields-with-sliders">
                      <InputWidget ref="inputWidgetsRef"
                        v-for="(input, index) in actualUiJson.input"
                        v-model="inputValues[index]!"
                        v-show="showInput[index]"
                        :key="`input_${index}`"
                        :name="input.name"
                        :defaultValue="input.defaultValue"
                        :maximumValue="locApi.isScalarInput(input) ? input.maximumValue : undefined"
                        :minimumValue="locApi.isScalarInput(input) ? input.minimumValue : undefined"
                        :possibleValues="locApi.isDiscreteInput(input) ? input.possibleValues : undefined"
                        :stepValue="locApi.isScalarInput(input) ? input.stepValue : undefined"
                        @change="onInputChange()"
                        @changeEnd="onInputChangeEnd()"
                        @atDefaultValueChange="(_name: string, atDefaultValue: boolean) => onInputAtDefaultValueChange(index, atDefaultValue)"
                      />
                    </div>
                  </section>

                  <!-- Runs -->

                  <section class="side-panel-section">
                    <div class="side-panel-header">
                      <h3 class="opencor-section-title opencor-section-title-small">Runs</h3>
                      <ToolbarButtonWidget :class="{ invisible: runs.length === 1 }"
                        icon="pi pi-trash"
                        label="Remove all tracked runs"
                        small
                        tooltipAlign="end"
                        :disabled="runs.length === 1"
                        @click="onRemoveAllRuns($event)"
                      />
                    </div>
                    <Button ref="trackRunButtonRef" class="w-full"
                      icon="pi pi-plus"
                      label="Track run"
                      outlined
                      size="small"
                      :disabled="!liveRunTrackable"
                      @click="onTrackRun"
                    />
                    <div ref="runsListRef" class="runs-list">
                      <div v-for="(run, index) in runs"
                        :key="run.id"
                        class="run-row opencor-hint-anchor"
                        :class="{ 'run-row-hidden': !run.isVisible }"
                      >
                        <ToolbarButtonWidget class="run-color-button"
                          icon="pi pi-circle-fill"
                          :label="`Change ${runName(run)} colour`"
                          small
                          :style="{ '--toolbar-button-color': run.color, '--toolbar-button-hover-color': run.color }"
                          @click="onToggleRunColorPopover(index, $event)"
                        />
                        <!--
                        Note: the name of a tracked run can get the keyboard focus, so that its details (i.e. its hint)
                              can also be seen using the keyboard and are read by assistive technologies (see hint.ts).
                        -->
                        <div v-hint.html.side="run.isLiveRun ? '' : run.tooltip"
                          class="run-name grow min-w-0"
                          :class="{ 'cursor-help': !run.isLiveRun }"
                          :tabindex="run.isLiveRun ? undefined : 0"
                        >
                          {{ runName(run, true) }}
                        </div>
                        <div class="run-actions">
                          <ToolbarButtonWidget class="run-visibility-button"
                            :icon="run.isVisible ? 'pi pi-eye' : 'pi pi-eye-slash'"
                            :label="`${run.isVisible ? 'Hide' : 'Show'} ${runName(run)}`"
                            small
                            tooltipAlign="end"
                            @click="onToggleRun(index)"
                          />
                          <ToolbarButtonWidget v-if="!run.isLiveRun" class="run-remove-button"
                            icon="pi pi-times"
                            :label="`Remove ${runName(run)}`"
                            small
                            tooltipAlign="end"
                            @click="onRemoveRun(index)"
                          />
                          <div v-else class="w-6 h-6"></div>
                        </div>
                      </div>
                    </div>
                    <div v-if="runs.length === 1" class="empty-state">
                      No runs are being tracked.
                    </div>
                  </section>

                  <!-- Note -->

                  <p v-if="preSimulationDuration" class="side-panel-hint">
                    <i class="pi pi-info-circle"></i>
                    <span>The simulation was run for <strong>{{ preSimulationDurationText }}</strong> prior to plotting.</span>
                  </p>
                </div>
              </ScrollPanel>
            </SplitterPanel>
            <SplitterPanel class="plots-column relative flex flex-col min-h-0" :size="sidePanelSizes[1]">
              <!--
              Note #1: our plots share the height of our plots column, but they cannot get smaller than a minimum height
                       (e.g., when there are many of them, or in our narrow layout), in which case our plots column
                       scrolls.
              Note #2: our plots are stacked, so they all share the same legend position (see plotsLegendPosition), so
                       that moving the legend of one of them moves those of the others, keeping their legends lined up.
                       Similarly, they all share whether their legend is shown (see plotsShowLegend), so that hiding the
                       legend of one of them hides those of the others, keeping their plotting areas lined up.
              -->
              <div class="flex flex-col grow gap-2 min-h-0 overflow-y-auto" :class="{ 'invisible pointer-events-none': simulationIssues.length }">
                <GraphPanelWidget
                  v-for="(_plot, index) in actualUiJson.output.plots"
                  :key="`plot_${index}`"
                  class="w-full min-h-40"
                  :xAxisAlign="plotsXAxisAlignGroup"
                  :xAxisSync="linkedAxisSyncGroup(plotsXAxisSyncGroups[index])"
                  :yAxisSync="linkedAxisSyncGroup(plotsYAxisSyncGroups[index])"
                  v-model:showLegend="plotsShowLegend"
                  v-model:legendPosition="plotsLegendPosition"
                  :contextMenuItems="plotContextMenuItemsCallback(index)"
                  :data="compData[index] || { traces: [] }"
                />
              </div>
              <!--
              Note: in simulation-only mode, we have no toolbar, so our Stop button is shown above our plots instead
                    (see the Stop button in our toolbar).
              -->
              <ToolbarButtonWidget v-if="simulationOnly && slowSimulation" ref="stopButtonRef"
                class="floating-stop-button"
                icon="pi pi-stop-circle"
                accent="danger"
                label="Stop simulation"
                tooltipAlign="end"
                @focus="onStopButtonFocus"
                @click="onStopSimulation"
              />
              <IssuesView v-show="simulationIssues.length" class="absolute inset-0 m-4" :issues="simulationIssues">
                <template v-if="!simulationOnly" #footer>
                  <Button icon="pi pi-cog" label="Open settings" size="small" @mousedown.prevent @click="settingsVisible = true" />
                </template>
              </IssuesView>
            </SplitterPanel>
          </Splitter>
        </div>
      </div>
      <Teleport :to="opencorElement" :disabled="!opencorElement">
        <SimulationExperimentInteractiveViewSettingsDialog class="simulation-experiment-view"
          v-model:visible="settingsVisible"
          :centreOn="fileTabElement"
          :settings="settings"
          :voiId="voiId"
          :voiName="voiName"
          :voiUnit="voiUnit"
          :allModelParameters="allModelParameters"
          :editableModelParameters="editableModelParameters"
          @ok="onSettingsOk"
          @close="settingsVisible = false"
        />
      </Teleport>
      <Popover ref="runColorPopoverRef" :appendTo="appendTarget"
        @show="runColorPopoverVisible = true"
        @hide="runColorPopoverVisible = false"
      >
        <div class="flex p-2 gap-2" tabindex="-1" :autofocus="!runColorPopoverOpenedUsingKeyboard" @keydown="onColorSwatchesKeyDown">
          <button class="color-swatch cursor-pointer w-6 h-6 rounded-md"
            v-for="(name, color) in colors.PALETTE" :key="color"
            type="button"
            :style="`background-color: ${color};`"
            :class="{ 'color-swatch-selected': color === runs[runColorPopoverIndex]?.color }"
            :autofocus="runColorPopoverOpenedUsingKeyboard && color === runs[runColorPopoverIndex]?.color"
            :aria-pressed="color === runs[runColorPopoverIndex]?.color"
            v-hint="name"
            @click="onRunColorChange(runColorPopoverIndex, color)"
          />
        </div>
      </Popover>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { ContextMenuAction, ContextMenuItem, PlotData, PlotLegendPosition, PlotTrace } from '@opencor/plot';
import * as vueusecore from '@vueuse/core';
import Popover from 'primevue/popover';
import * as vue from 'vue';

import type { OpenCORExternalDataEvent, OpenCORSimulationDataEvent, OpenCORSimulationDataValue } from '../../../index';

import * as colors from '../../common/colors';
import * as common from '../../common/common';
import { LONG_DELAY, MEDIUM_DELAY, TOAST_LIFE } from '../../common/constants';
import * as dependencies from '../../common/dependencies';
import * as externalData from '../../common/externalData';
import { vHint } from '../../common/hint';
import * as locCommon from '../../common/locCommon';
import * as math from '../../common/math';
import * as vueCommon from '../../common/vueCommon';
import * as locApi from '../../libopencor/locApi';
import * as locSedApi from '../../libopencor/locSedApi';
import * as locUiJsonApi from '../../libopencor/locUiJsonApi';

import type { SimulationExperimentInteractiveViewSettings } from '../dialogs/SimulationExperimentInteractiveViewSettingsDialog.vue';
import { useOpenCORContext } from '../OpenCORContext';
import { toastIssueDetail, useOpenCORToast } from '../OpenCORToast';
import GraphPanelWidget from '../widgets/GraphPanelWidget.vue';
import InputWidget from '../widgets/InputWidget.vue';

import './simulation-experiment-view.css';

interface SimulationRun {
  id: string;
  inputParameters: Record<string, number>;
  isVisible: boolean;
  data: PlotData[];
  color: string;
  tooltip: string;
  isLiveRun: boolean;
  number?: number;
}

interface ExternalDataValues {
  x: math.FloatArray;
  y: math.FloatArray;
}

interface ExternalDataSamples {
  voi: math.FloatArray;
  values: Record<string, math.FloatArray>;
  nbOfUnmaskedSamples: number;
}

const props = defineProps<{
  file: locApi.File;
  uiJson?: locApi.UiJson;
}>();

const emit = defineEmits<{
  simulationData: [];
}>();

const { simulationOnly } = useOpenCORContext();
const addToast = useOpenCORToast();

const opencorElement = vue.shallowRef<HTMLElement | null>(null);
const fileTabElement = vue.shallowRef<HTMLElement | null>(null);
// Note: our settings dialog is rendered in our OpenCOR element (rather than in our file tab) so that, like all the
//       other dialogs, it covers the whole of OpenCOR, including our main menu and file tabs. It still gets our styles
//       since it is given our simulation-experiment-view class, and it is still centred over our file tab, i.e. the
//       element in which we are laid out (our nearest positioned ancestor).
const rootRef = vue.shallowRef<HTMLElement | null>(null);
const settingsVisible = vue.ref<boolean>(false);
const document = props.file.document();
const documentIssues = document.issues();
const isDocumentValid = documentIssues.length === 0;
const uniformTimeCourse = isDocumentValid ? (document.simulation(0) as locApi.SedUniformTimeCourse) : null;
const cvode = uniformTimeCourse?.cvode() ?? null;
const mathEval = new math.Float64ArrayMath();
const model = isDocumentValid ? document.model(0) : null;

// Whether we use a narrow layout, i.e. whether our side panel is stacked above our plots (see .narrow-layout below).

const narrowLayout = vueCommon.useNarrowLayout(rootRef);
const { sizes: sidePanelSizes, onResizeEnd: onSidePanelResizeEnd } = vueCommon.useSidePanelSplitter(narrowLayout);

vueCommon.useSplitterGrips(rootRef);

// Some helper functions to evaluate and apply the model changes resulting from the given parameters and scope.

interface ModelChange {
  componentName: string;
  variableName: string;
  newValue: string;
}

const evaluateModelChanges = (
  parameters: locApi.UiJsonParameter[],
  modelScope: math.ExpressionScope,
  issues: locApi.Issue[]
): ModelChange[] => {
  const res: ModelChange[] = [];

  for (const parameter of parameters) {
    const componentVariableNames = parameter.name.split('/');

    if (componentVariableNames[0] && componentVariableNames[1]) {
      try {
        res.push({
          componentName: componentVariableNames[0],
          variableName: componentVariableNames[1],
          newValue: String(mathEval.evaluate(parameter.value, modelScope))
        });
      } catch (error: unknown) {
        issues.push({
          type: locApi.IssueType.ERROR,
          description: `An error occurred while applying model parameter '${parameter.name}' (${common.formatMessage(common.formatError(error), false)}).`
        });
      }
    }
  }

  return res;
};

const applyModelChanges = (modelChanges: ModelChange[]): void => {
  if (!model) {
    return;
  }

  model.removeAllChanges();

  for (const modelChange of modelChanges) {
    model.addChange(modelChange.componentName, modelChange.variableName, modelChange.newValue);
  }
};

// Our UI JSON with the structure that our view relies on (i.e. one that can be safely accessed). If our original UI
// JSON doesn't have that structure (e.g., it has no output), then the parts that don't have it are replaced with empty
// equivalents while the other parts are kept as is, so that they can still be used (e.g., in our settings dialog). Any
// issue with our original UI JSON is then reported (see uiJsonIssues).

const uiJsonWithExpectedStructure = props.uiJson ? locApi.uiJsonWithExpectedStructure(props.uiJson) : undefined;
const uiJsonStructureRepaired = vue.ref<boolean>(uiJsonWithExpectedStructure?.repaired ?? false);

// Apply the model changes resulting from our default input values before instantiating our document, so that our first
// simulation run can use our instance rather than have to instantiate our document again (see updateSimulation()).
// Note: if those model changes result in our instance having issues, then we instantiate our document without them so
//       that our view remains usable (any issue with those model changes will be reported when running the simulation).
//       Also, our UI JSON has yet to be validated at this stage, so we ignore any error that may occur while evaluating
//       those model changes (any issue with our UI JSON will be reported once it has been validated).

const NO_MODEL_CHANGES_KEY = JSON.stringify([]);
let instanceModelChangesKey = NO_MODEL_CHANGES_KEY;

if (model && uiJsonWithExpectedStructure) {
  try {
    const initialModelScope: math.ExpressionScope = {};

    for (const input of uiJsonWithExpectedStructure.uiJson.input) {
      initialModelScope[input.id] = input.defaultValue;
    }

    const initialModelChanges = evaluateModelChanges(
      uiJsonWithExpectedStructure.uiJson.parameters,
      initialModelScope,
      []
    );

    applyModelChanges(initialModelChanges);

    instanceModelChangesKey = JSON.stringify(initialModelChanges);
  } catch (_error: unknown) {
    applyModelChanges([]);

    instanceModelChangesKey = NO_MODEL_CHANGES_KEY;
  }
}

let instance = isDocumentValid ? document.instantiate() : null;

if (instance?.hasIssues() && instanceModelChangesKey !== NO_MODEL_CHANGES_KEY) {
  instance.release();

  applyModelChanges([]);

  instance = document.instantiate();
  instanceModelChangesKey = NO_MODEL_CHANGES_KEY;
}

let instanceIsPristine = true;
// Note: whether our instance has never been run. If so, and if it was built with the same model changes as those wanted
//       by our next simulation run (see instanceModelChangesKey), then that run can use it as is rather than build a
//       new one. In practice, this only applies to our first simulation run.
let simulationDataAvailable = false;
// Note: whether our instance task holds the data of a simulation run that has successfully completed (see
//       runSimulation() and simulationData()).
const issues = documentIssues.length > 0 ? documentIssues : (instance?.issues() ?? []);
let instanceTask = issues.length > 0 ? null : (instance?.task(0) ?? null);
const allModelParameters = vue.ref<string[]>([]);
const editableModelParameters = vue.ref<string[]>([]);

// Populate our model parameters.
// Note: this must be done before validating our UI JSON (see uiJsonIssues below) since its validation checks that the
//       model parameters it refers to exist.

if (instanceTask) {
  vueCommon.populateParameters(allModelParameters, instanceTask);
  vueCommon.populateParameters(editableModelParameters, instanceTask, true);
}

const voiName = vue.ref(instanceTask ? instanceTask.voiName() : '');
const voiId = vue.ref(instanceTask ? (voiName.value.split('/')[1] ?? '') : '');
const voiUnit = vue.ref(instanceTask ? instanceTask.voiUnit() : '');

const actualUiJson = vue.ref<locApi.UiJson>(
  // Note: we deep clone our UI JSON, sharing its external data values rather than copying them (see cloneUiJson()), and
  //       normalise it to make sure that its external data values are Float64Arrays rather than plain arrays. Indeed,
  //       plain arrays would be deeply tracked by Vue (i.e. element by element), which would be both slow and memory
  //       hungry for large external data.

  uiJsonWithExpectedStructure
    ? locApi.normaliseUiJson(locApi.cloneUiJson(uiJsonWithExpectedStructure.uiJson))
    : {
        input: [],
        output: {
          data: [
            {
              id: voiId.value,
              name: voiName.value
            }
          ],
          plots: []
        },
        parameters: []
      }
);

const uiJsonEmpty = vue.computed<boolean>(() => {
  if (uiJsonStructureRepaired.value) {
    // Our original UI JSON didn't have the expected structure, so it isn't empty, it's invalid (see uiJsonIssues).

    return false;
  }

  if (
    actualUiJson.value.input.length === 0 &&
    actualUiJson.value.parameters.length === 0 &&
    (actualUiJson.value.output.externalData?.length ?? 0) === 0 &&
    actualUiJson.value.output.plots.length === 0
  ) {
    if (actualUiJson.value.output.data.length === 0) {
      return true;
    }

    if (actualUiJson.value.output.data.length === 1) {
      const data = actualUiJson.value.output.data[0];

      return !!(data && data.id === voiId.value && data.name === voiName.value);
    }
  }

  return false;
});

const isSimulating = vue.ref<boolean>(false);
// Note: whether a simulation is running, including in between the simulation runs of an input simulation update (see
//       updateSimulation()). It is used, among other things, to prevent the current run from being tracked while a
//       simulation is running (see onTrackRun()).
const liveData = vue.ref<PlotData[]>([]);

// The progress and status of our simulation, which we show in our toolbar, as in the Standard view.
// Note #1: a simulation run is usually quick, in which case its plots get updated straightaway and showing its progress
//          and status would just be distracting (e.g., while dragging a slider), so we only show them if we have been
//          simulating for a while (see onIsSimulatingChanged()).
// Note #2: our status is announced by assistive technologies through a visually hidden live region, which doesn't
//          include the progress of our simulation since it would otherwise get announced every time it changes (our
//          progress bar already exposes it).

interface LastRun {
  outcome: 'completed' | 'stopped' | 'failed';
  time?: number;
}

const progress = vue.ref<number>(0);
const progressShown = vue.ref<boolean>(false);
const slowSimulation = vue.ref<boolean>(false);
const lastRun = vue.ref<LastRun | null>(null);
let lastSimulationTime: number | undefined;
let slowSimulationTimer: ReturnType<typeof setTimeout> | undefined;
let progressResetTimer: ReturnType<typeof setTimeout> | undefined;
let progressReset = 0;
let runStatusTimer: ReturnType<typeof setTimeout> | undefined;

// Why our last simulation run was cancelled, if it was (see cancelSimulation()).

let simulationCancellation: 'stopped' | 'cancelled' | null = null;

const runStatus = vue.computed<{ type: string; icon: string; label: string } | null>(() => {
  if (slowSimulation.value) {
    return { type: 'running', icon: 'pi pi-hourglass', label: `Running... ${Math.round(progress.value)}%` };
  }

  switch (lastRun.value?.outcome) {
    case 'completed':
      return {
        type: 'completed',
        icon: 'pi pi-check-circle',
        label: lastRun.value.time !== undefined ? `Completed in ${common.formatTime(lastRun.value.time)}` : 'Completed'
      };
    case 'stopped':
      return { type: 'stopped', icon: 'pi pi-stop-circle', label: 'Stopped' };
    case 'failed':
      return { type: 'failed', icon: 'pi pi-times-circle', label: 'Failed' };
    default:
      return null;
  }
});

const runStatusAnnouncement = vue.computed<string>(() => {
  return runStatus.value?.type === 'running' ? 'Running...' : (runStatus.value?.label ?? '');
});

const onIsSimulatingChanged = (simulating: boolean): void => {
  clearTimeout(slowSimulationTimer);

  slowSimulationTimer = undefined;

  if (simulating) {
    // We have started simulating, so forget about our previous status (unless our previous run failed, in which case
    // our issues are still shown) and only show our progress and status if we are still simulating after a while.

    clearTimeout(runStatusTimer);
    clearTimeout(progressResetTimer);

    ++progressReset;

    if (lastRun.value?.outcome !== 'failed') {
      lastRun.value = null;
    }

    progress.value = 0;
    progressShown.value = false;

    slowSimulationTimer = setTimeout(() => {
      slowSimulationTimer = undefined;

      progressShown.value = true;
      slowSimulation.value = true;
    }, LONG_DELAY);

    return;
  }

  // We have stopped simulating, so report whether our simulation failed, was stopped or, if it was slow, completed. If
  // our progress bar is shown, then we show it at 100% (now that our results have been plotted), unless our simulation
  // was stopped or cancelled, before resetting it after a short delay (as in the Standard view). A completed status
  // only confirms what can be seen, so we hide it after a while, unlike a stopped status since our plots then don't
  // reflect our simulation inputs anymore.
  // Note: a cancelled simulation (e.g., because our settings have changed) is neither completed nor stopped, so we
  //       don't report anything for it (see cancelSimulation()).

  const wasSlow = slowSimulation.value;
  const cancellation = simulationCancellation;

  slowSimulation.value = false;
  simulationCancellation = null;

  // Note: we only start the delay once our UI has been painted since plotting our results may take longer than it.

  if (progressShown.value) {
    const currentProgressReset = ++progressReset;

    if (!cancellation) {
      progress.value = 100;
    }

    void common.waitForNextPaint().then(() => {
      if (currentProgressReset === progressReset) {
        progressResetTimer = setTimeout(() => {
          progressResetTimer = undefined;

          progress.value = 0;
        }, MEDIUM_DELAY);
      }
    });
  }

  if (cancellation === 'stopped') {
    lastRun.value = { outcome: 'stopped' };
  } else if (cancellation) {
    lastRun.value = null;
  } else if (simulationIssues.value.length) {
    lastRun.value = { outcome: 'failed' };
  } else if (wasSlow) {
    lastRun.value = { outcome: 'completed', time: lastSimulationTime };

    runStatusTimer = setTimeout(() => {
      runStatusTimer = undefined;

      lastRun.value = null;
    }, TOAST_LIFE);
  } else {
    lastRun.value = null;
  }
};

vue.watch(isSimulating, onIsSimulatingChanged);

// The group of plots whose X axes are to line up, i.e. all our plots (and only ours, hence a symbol, which is unique to
// this instance of our view).

const plotsXAxisAlignGroup = Symbol('plotsXAxisAlignGroup');

// The legend position of our plots, which they all share since their X axes are aligned (see plotsXAxisAlignGroup), so
// that their plotting areas stay lined up.
// Note #1: we don't rely on the syncLegendPosition prop of our plots since it only works within an xAxisSync group,
//          i.e. among the plots whose X axes are linked. So, a plot with different X values (e.g., a phase plot) or
//          whose X axis got unlinked would keep its own legend position, and its plotting area would no longer be lined
//          up with those of the other plots.
// Note #2: our legend position is undefined until the legend of one of our plots gets moved, so that our plots start
//          with the default legend position of @opencor/plot, just like in our Standard view.
// Note #3: our legend position is deliberately kept when our settings get changed (e.g., when some plots are added,
//          removed or replaced), just like whether the axes of our plots are unlinked (see unlinkedAxisSyncGroups), but
//          it is not saved, just like in our Standard view, since it is a viewing preference rather than a setting.

const plotsLegendPosition = vue.ref<PlotLegendPosition>();

// Whether the legend of our plots is shown, which they all share for the same reason as their legend position (see
// plotsLegendPosition), i.e. so that hiding the legend of one of our plots doesn't leave its plotting area out of line
// with those of our other plots.
// Note: just like our legend position, whether our legend is shown is deliberately kept when our settings get changed,
//       but it is not saved since it is a viewing preference rather than a setting.

const plotsShowLegend = vue.ref<boolean>(true);

// The groups of plots whose X (or Y) axes are to be linked (i.e. synchronised), i.e. our plots that share the same X
// (or Y) values, so that zooming or panning one of them along that axis does the same to the others. For example, our
// plots against time get their X axes linked, so that hovering one of them also shows the values of the others, while
// our phase plots of the same variable get their X or Y axes linked. A plot that doesn't share its X (or Y) values with
// any other plot is not linked to any other plot along that axis.
// Note #1: the X (or Y) values of a plot are those of all its traces (in no particular order), not just those of its
//          main trace. Indeed, linked axes are fitted to the data of all the plots in their group, so an additional
//          trace that only one plot has (e.g., 1000*m alongside V) would otherwise change the range of the others.
// Note #2: the X (or Y) axes of the plots in a group can be unlinked (and linked again) using the X (or Y) axis submenu
//          of their context menu (see plotContextMenuItems()), without affecting any other group.
// Note #3: a group is kept for as long as some plots share its X (or Y) values, so that a plot doesn't leave and join
//          its group again whenever our groups are recomputed (e.g., when our settings get changed), but it is
//          forgotten (incl. whether it was unlinked) once they don't, so that we don't keep track of all the X (or Y)
//          values that some plots have ever shared. To this end, our groups are computed from our previous ones, which
//          Vue gives to the getter of a computed property, so that this getter has no side effects.
// Note #4: X (or Y) values are compared using their canonical form (see canonicalExpression() in math.ts), so that
//          plots whose X (or Y) values are written differently but mean the same thing (e.g., 2*t and 2 * t) are in the
//          same group.

type PlotAxisName = 'x' | 'y';

interface AxisSyncGroups {
  groups: Map<string, symbol>;
  plotsGroups: (symbol | undefined)[];
}

const unlinkedAxisSyncGroups = vue.reactive(new Set<symbol>());

const axisSyncGroups = (axis: PlotAxisName, oldAxisSyncGroups: AxisSyncGroups | undefined): AxisSyncGroups => {
  const plots = actualUiJson.value.output.plots;
  const oldGroups = oldAxisSyncGroups?.groups;
  const groups = new Map<string, symbol>();
  const plotValue = (plot: locApi.UiJsonOutputPlot): string | undefined => {
    const values = new Set<string>();

    // Note: our UI JSON may be invalid (see uiJsonIssues below), so a trace may have no X (or Y) value, a non-string
    //       one, or a blank one (which has a canonical form, i.e. "undefined", even though it is not an expression).
    //       Rather than break our view before its issues can be shown, we then don't put that plot in any group, so
    //       that it doesn't get linked to another plot with such a trace as if they had the same X (or Y) values.

    for (const trace of [plot, ...(plot.additionalTraces ?? [])]) {
      if (trace) {
        const value: unknown = axis === 'x' ? trace.xValue : trace.yValue;

        if (typeof value !== 'string' || !value.trim()) {
          return undefined;
        }

        values.add(math.canonicalExpression(value));
      }
    }

    return JSON.stringify([...values].sort());
  };
  const plotsValues = plots.map((plot) => (plot ? plotValue(plot) : undefined));
  const valueCounts = new Map<string, number>();

  for (const value of plotsValues) {
    if (value !== undefined) {
      valueCounts.set(value, (valueCounts.get(value) ?? 0) + 1);
    }
  }

  const plotsGroups = plotsValues.map((value) => {
    if (value === undefined || (valueCounts.get(value) ?? 0) < 2) {
      return undefined;
    }

    const group = groups.get(value) ?? oldGroups?.get(value) ?? Symbol(`${axis}AxisSyncGroup::${value}`);

    groups.set(value, group);

    return group;
  });

  return { groups, plotsGroups };
};

const xAxisSyncGroups = vue.computed<AxisSyncGroups>((oldXAxisSyncGroups) => axisSyncGroups('x', oldXAxisSyncGroups));
const yAxisSyncGroups = vue.computed<AxisSyncGroups>((oldYAxisSyncGroups) => axisSyncGroups('y', oldYAxisSyncGroups));
const plotsXAxisSyncGroups = vue.computed<(symbol | undefined)[]>(() => xAxisSyncGroups.value.plotsGroups);
const plotsYAxisSyncGroups = vue.computed<(symbol | undefined)[]>(() => yAxisSyncGroups.value.plotsGroups);

// Forget about the unlinked groups that are no longer used (see Note #3 above).

vue.watch([plotsXAxisSyncGroups, plotsYAxisSyncGroups], ([newPlotsXAxisSyncGroups, newPlotsYAxisSyncGroups]) => {
  const usedAxisSyncGroups = new Set([...newPlotsXAxisSyncGroups, ...newPlotsYAxisSyncGroups]);

  for (const group of unlinkedAxisSyncGroups) {
    if (!usedAxisSyncGroups.has(group)) {
      unlinkedAxisSyncGroups.delete(group);
    }
  }
});

// The group to which the X (or Y) axis of a plot is to be linked, i.e. its group unless that group has been unlinked.

const linkedAxisSyncGroup = (group: symbol | undefined): symbol | undefined => {
  return group && !unlinkedAxisSyncGroups.has(group) ? group : undefined;
};

const plotContextMenuItems = (items: ContextMenuItem[], index: number): ContextMenuItem[] => {
  // Add a checkable item to the X (or Y) axis submenu of a plot, to link or unlink the axes of the plots in its group.
  // Note #1: the item is always there, so that our context menu always looks the same, but it is disabled if the plot
  //          isn't in a group along that axis, i.e. if it shares its X (or Y) values with no other plot.
  // Note #2: the X axis submenu of a plot whose X axis is linked has an item to show (or not) the hover tooltip of the
  //          other plots of its group (see syncHoverTooltip in @opencor/plot), after a separator, in which case our
  //          item goes just before it rather than at the end of the submenu after a separator of its own.

  const addLinkedItem = (axis: PlotAxisName, syncGroups: (symbol | undefined)[]): void => {
    const axisItems = items.find((item): item is ContextMenuAction => 'id' in item && item.id === `${axis}Axis`)?.items;

    if (!axisItems) {
      return;
    }

    const group = syncGroups[index];
    const linkedItem: ContextMenuAction = {
      label: 'Linked',
      checked: !!group && !unlinkedAxisSyncGroups.has(group),
      disabled: !group,
      ...(group
        ? {
            command: () => {
              if (unlinkedAxisSyncGroups.has(group)) {
                unlinkedAxisSyncGroups.delete(group);
              } else {
                unlinkedAxisSyncGroups.add(group);
              }
            }
          }
        : {})
    };
    const syncHoverTooltipIndex = axisItems.findIndex((item) => 'id' in item && item.id === 'syncHoverTooltip');

    if (syncHoverTooltipIndex === -1) {
      axisItems.push({ separator: true }, linkedItem);
    } else {
      axisItems.splice(syncHoverTooltipIndex, 0, linkedItem);
    }
  };

  addLinkedItem('x', plotsXAxisSyncGroups.value);
  addLinkedItem('y', plotsYAxisSyncGroups.value);

  return items;
};

// The callback that gives its context menu items to a plot (see plotContextMenuItems()), which is the same for a given
// plot for the lifetime of our view, so that a plot doesn't get re-rendered whenever our view gets re-rendered, as it
// would if it got a new callback every time.
// Note: a plot still gets up-to-date context menu items since our callback gets the groups of our plots (and whether
//       they are linked) when it is called, i.e. when the plot builds its context menu items, which it does again if
//       any of those has changed since it is reactive state.

const plotsContextMenuItems: ((items: ContextMenuItem[]) => ContextMenuItem[])[] = [];

const plotContextMenuItemsCallback = (index: number): ((items: ContextMenuItem[]) => ContextMenuItem[]) => {
  plotsContextMenuItems[index] ??= (items: ContextMenuItem[]): ContextMenuItem[] => plotContextMenuItems(items, index);

  return plotsContextMenuItems[index];
};

const uiJsonIssues = vue.ref<locApi.Issue[]>(
  locApi.validateUiJson(uiJsonStructureRepaired.value ? props.uiJson : actualUiJson.value, {
    allModelParameters: allModelParameters.value,
    editableModelParameters: editableModelParameters.value
  })
);

// Remove the model changes resulting from our default input values if our UI JSON is invalid.
// Note: we applied them before validating our UI JSON (see above), but we don't run any simulation with an invalid UI
//       JSON, so they would otherwise be left in our document and, therefore, be exported with it (see
//       onDownloadOmexFile()). Our instance was, however, built with them, so it must not be reused by our next
//       simulation run (e.g., if our UI JSON gets fixed through our settings dialog).

if (uiJsonIssues.value.length && instanceModelChangesKey !== NO_MODEL_CHANGES_KEY) {
  applyModelChanges([]);

  instanceIsPristine = false;
}

const simulationIssues = vue.ref<locApi.Issue[]>([]);
const inputValues = vue.ref<number[]>([]);
const showInput = vue.ref<boolean[]>([]);
const inputsShownAtDefaultValues = vue.ref<(boolean | undefined)[]>([]);
const inputWidgetsRef = vue.ref<InstanceType<typeof InputWidget>[]>([]);
const idToInfo = new Map<string, locCommon.SimulationDataInfo>();

// A helper function to retrieve the simulation data information for the given name (see
// locCommon.simulationDataInfoLookup()).

const simulationDataInfo = locCommon.simulationDataInfoLookup();

// A helper function to retrieve the simulation data value for the given simulation data information.
// Note: with the WASM version of libOpenCOR, the simulation data may be a view of the WASM heap, so we need to copy it.
//       Otherwise, it would become a dangling view (with potentially corrupted data) as soon as the corresponding
//       instance gets released (e.g., when it gets reinstantiated by a newer simulation run), which would in turn mess
//       up our plots (in particular those of our tracked runs). With the C++ version of libOpenCOR, the simulation data
//       is already a copy that we own, so there is no need to copy it again.

const simulationDataValue = (
  task: locSedApi.SedInstanceTask,
  info: locCommon.SimulationDataInfo
): OpenCORSimulationDataValue => {
  const res = locCommon.simulationDataValue(task, info);

  return locApi.cppVersion() ? res : { ...res, data: new Float64Array(res.data) };
};

const runs = vue.ref<SimulationRun[]>([
  {
    id: 'live',
    inputParameters: {},
    isVisible: true,
    data: [],
    color: colors.DEFAULT_COLOR,
    tooltip: '',
    isLiveRun: true
  }
]);

// The number of our last tracked run, which a tracked run keeps (rather than being numbered after its position), so
// that removing a run doesn't renumber the other ones. Our numbering starts again once there are no tracked runs
// anymore.

let trackedRunId = 0;
let simulationGeneration = 0;
const runColorPopoverIndex = vue.ref<number>(-1);
const runColorPopoverVisible = vue.ref<boolean>(false);
const runColorPopoverOpenedUsingKeyboard = vue.ref<boolean>(false);
const runColorPopoverRef = vue.ref<InstanceType<typeof Popover> | undefined>();
const appendTarget = vueCommon.useAppendTarget(rootRef as unknown as vue.Ref<HTMLElement | null>);

const compData = vue.computed<PlotData[]>(() => {
  // Combine the live data with the data from the tracked runs.

  const liveDataVal = liveData.value;
  const runsVal = runs.value;
  const runsCount = runsVal.length;
  const res: PlotData[] = [];
  const paletteColors = colors.PALETTE_COLORS;
  const paletteColorsLength = paletteColors.length;

  const addRunTraces = (traces: PlotTrace[], plotIndex: number, runIndex: number): void => {
    const run = runsVal[runIndex];

    if (!run) {
      return;
    }

    if (!run.isVisible) {
      return;
    }

    const runColorIndex = paletteColors.indexOf(run.color);
    const baseColorIndex = Math.max(0, runColorIndex);
    const data = run.isLiveRun ? liveDataVal[plotIndex] : run.data[plotIndex];
    const dataTraces = data?.traces;

    if (!dataTraces?.length) {
      return;
    }

    const runLabel = runsCount === 1 ? undefined : run.isLiveRun ? 'Live' : `#${run.number}`;
    const suffix = runLabel ? ` [${runLabel}]` : '';

    for (let k = 0; k < dataTraces.length; ++k) {
      const dataTrace = dataTraces[k];

      if (!dataTrace) {
        continue;
      }

      traces.push({
        ...dataTrace,
        traceId: `${run.id}::${dataTrace.traceId ?? `${dataTrace.xValue}::${dataTrace.yValue}::${k}`}`,
        name: dataTrace.name + suffix,
        runLabel,
        line: {
          ...dataTrace.line,
          color: paletteColors[(baseColorIndex + k) % paletteColorsLength] ?? colors.DEFAULT_COLOR
        },
        legendRank: run.isLiveRun ? 1 : undefined
      });
    }
  };

  for (let i = 0; i < liveDataVal.length; ++i) {
    const traces: PlotTrace[] = [];

    // Add the traces for the tracked runs first and then the live run, so that the live run is always drawn on top of
    // the tracked runs (GraphPanelWidget draws traces in the order in which they are given).
    // Note: the live run is still listed first in the legend since its traces have a legend rank of 1 while those of
    //       the tracked runs have the default legend rank of 1000.

    for (let j = 1; j < runsCount; ++j) {
      addRunTraces(traces, i, j);
    }

    addRunTraces(traces, i, 0);

    res.push({
      xAxis: liveDataVal[i]?.xAxis,
      yAxis: liveDataVal[i]?.yAxis,
      traces
    });
  }

  return res;
});

const settings = vue.computed<SimulationExperimentInteractiveViewSettings>(() => {
  const actualUiJsonVal = actualUiJson.value;

  return {
    simulation: {
      initialPoint: uniformTimeCourse?.initialTime() ?? 0,
      startingPoint: uniformTimeCourse?.outputStartTime() ?? 0,
      endingPoint: uniformTimeCourse?.outputEndTime() ?? 0,
      pointInterval: uniformTimeCourse
        ? common.divideNumbers(
            common.subtractNumbers(uniformTimeCourse.outputEndTime(), uniformTimeCourse.outputStartTime()),
            uniformTimeCourse.numberOfSteps()
          )
        : 1
    },
    solvers: {
      cvodeMaximumStep: cvode?.maximumStep() ?? 0
    },
    interactive: {
      uiJson: actualUiJsonVal
    }
  };
});

const preSimulationDuration = vue.computed<number>(() => {
  const settingsVal = settings.value;

  return common.subtractNumbers(settingsVal.simulation.startingPoint, settingsVal.simulation.initialPoint);
});
const preSimulationDurationText = vue.computed<string>(() => {
  const duration = common.formatNumber(preSimulationDuration.value);

  return voiUnit.value ? `${duration} ${voiUnit.value}` : duration;
});

// A helper function to serialise some settings so that they can be compared with some other settings.
// Note: our settings dialog adds an empty list of external data to a UI JSON that doesn't have any, so we ignore an
//       empty list of external data to avoid detecting changes where there are none.

const serialisedSettings = (settingsToSerialise: SimulationExperimentInteractiveViewSettings): string => {
  return JSON.stringify(vue.toRaw(settingsToSerialise), (key: string, value: unknown): unknown => {
    if (key === 'externalData' && Array.isArray(value) && !value.length) {
      return undefined;
    }

    return locApi.uiJsonReplacer(key, value);
  });
};

const oldSettings = vue.ref<string>(serialisedSettings(settings.value));

// Add an information issue to some simulation issues, telling the user to check our settings (which can be opened using
// the Open settings button below our issues, see our template).
// Note: our settings cannot be accessed in simulation-only mode (since our toolbar is hidden), so there is no point in
//       telling the user to check them.

const informationIssue: locApi.Issue = {
  type: locApi.IssueType.INFORMATION,
  description: 'Please check the simulation settings and try again.'
};

const addInformationIssue = (issues: locApi.Issue[]): void => {
  if (!simulationOnly.value) {
    issues.push(informationIssue);
  }
};

// Update (initialise) our UI from the current actualUiJson.

const updateUi = (): void => {
  inputValues.value = actualUiJson.value.input.map((input: locApi.UiJsonInput) => {
    return input.defaultValue;
  });
  showInput.value = actualUiJson.value.input.map((input: locApi.UiJsonInput) => {
    return (input.visible ?? 'true') !== 'false';
  });
  inputsShownAtDefaultValues.value = [];
};

// A helper function to generate a unique external data ID based on a candidate name and a set of already used IDs.

const uniqueOutputDataId = (name: string, usedIds: Set<string>): string => {
  const normalisedId = `${name.replace(/[^A-Za-z0-9_]/g, '_')}_ext`;
  let res = normalisedId;
  let suffix = 0;

  while (usedIds.has(res)) {
    res = `${normalisedId}_${++suffix}`;
  }

  usedIds.add(res);

  return res;
};

// A helper function to replace data IDs in an expression with its corresponding external data IDs.

const replaceWithExternalDataIds = (expression: string, mapping: Map<string, string>): string => {
  let res = expression;
  const sortedMapping = [...mapping].sort(([a], [b]) => {
    return b.length - a.length;
  });

  for (const [dataId, externalDataId] of sortedMapping) {
    let newRes = '';
    let i = 0;

    while (i < res.length) {
      if (res.startsWith(dataId, i)) {
        const prevChar = i === 0 ? '' : res.charAt(i - 1);
        const nextChar = i + dataId.length >= res.length ? '' : res.charAt(i + dataId.length);

        if (!/[A-Za-z0-9_]/.test(prevChar) && !/[A-Za-z0-9_]/.test(nextChar)) {
          newRes += externalDataId;

          i += dataId.length;

          continue;
        }
      }

      newRes += res[i++];
    }

    res = newRes;
  }

  return res;
};

// A helper function to add some external data to the simulation.

const addedExternalDataHashes = new Set<string>();
const inFlightExternalDataHashes = new Set<string>();

const addExternalData = async (
  csv: string,
  voiExpression: string | undefined,
  modelParameters: string[],
  signal?: AbortSignal
): Promise<OpenCORExternalDataEvent> => {
  const addedEvent = (): OpenCORExternalDataEvent => {
    return {
      type: 'added',
      csv,
      issues: []
    };
  };
  const issueEvent = (issueMessages: string[]): OpenCORExternalDataEvent => {
    return {
      type: 'issue',
      csv,
      issues: issueMessages
    };
  };

  // Make sure that we are in simulation-only mode.

  if (!simulationOnly.value) {
    return Promise.resolve(
      issueEvent(['The exposed addExternalData() method is only available in simulation-only mode.'])
    );
  }

  // Make sure that we can retrieve the CSV data.

  let csvContents: string = '';

  if (common.isUrl(csv)) {
    try {
      const response = await common.fetchThroughCorsProxy(csv, 'csv', signal);

      if (!response.ok) {
        return Promise.resolve(
          issueEvent([`Could not retrieve the CSV file from ${csv} (${response.status}: ${response.statusText}).`])
        );
      }

      csvContents = await response.text();
    } catch (error: unknown) {
      return Promise.resolve(
        issueEvent([
          signal?.aborted
            ? `The retrieval of the CSV file from ${csv} was cancelled.`
            : `Could not retrieve the CSV file from ${csv} (${common.formatMessage(common.formatError(error), false)}).`
        ])
      );
    }
  } else {
    csvContents = csv;
  }

  if (!csvContents) {
    return Promise.resolve(
      issueEvent([common.isUrl(csv) ? `The CSV file from ${csv} is empty.` : 'The external CSV data is empty.'])
    );
  }

  // Make sure that we haven't already added this CSV data (based on a hash of the CSV contents) to avoid accidentally
  // adding the same data multiple times.

  const csvHash = common.xxh64(csvContents);

  if (addedExternalDataHashes.has(csvHash) || inFlightExternalDataHashes.has(csvHash)) {
    return Promise.resolve(issueEvent(['The external data has already been added.']));
  }

  inFlightExternalDataHashes.add(csvHash);

  try {
    // Make sure that we can parse the CSV data.

    let parsedCsv: externalData.ExternalCsvData;

    try {
      parsedCsv = externalData.parseExternalCsvData(csvContents);
    } catch (error: unknown) {
      return Promise.resolve(issueEvent([common.formatMessage(common.formatError(error))]));
    }

    // Make sure that the number of model parameters matches the number of data columns in the CSV file.

    if (parsedCsv.headers.length - 1 !== modelParameters.length) {
      return Promise.resolve(
        issueEvent([
          `The number of model parameters provided must match the number of data columns in the CSV file (i.e. ${parsedCsv.headers.length - 1}, not ${modelParameters.length}).`
        ])
      );
    }

    // Make sure that the model parameters are valid.

    const trimmedModelParameters = modelParameters.map((modelParameter) => {
      return modelParameter?.trim() ?? '';
    });
    const validationIssues: string[] = [];

    for (let i = 0; i < trimmedModelParameters.length; ++i) {
      const modelParameter = trimmedModelParameters[i];

      if (!modelParameter) {
        validationIssues.push(`Model parameter #${i + 1} must be a non-empty string.`);
      } else if (!/^\w+\/\w+$/.test(modelParameter)) {
        validationIssues.push(`Model parameter #${i + 1} must be of the form '<component>/<variable>'.`);
      }
    }

    if (validationIssues.length) {
      return Promise.resolve(issueEvent(validationIssues));
    }

    // Determine the output IDs that are currently being used so that we can avoid conflicts when adding our external
    // data IDs.

    const existingExternalData = actualUiJson.value.output.externalData ?? [];
    const usedOutputIds = new Set<string>();

    for (const existingExternalDataEntry of existingExternalData) {
      for (const dataEntry of existingExternalDataEntry.data) {
        if (dataEntry.id) {
          usedOutputIds.add(dataEntry.id);
        }
      }
    }

    for (const outputData of actualUiJson.value.output.data) {
      if (outputData.id) {
        usedOutputIds.add(outputData.id);
      }
    }

    // Add the external data to our UI JSON, making sure that we generate unique output data IDs for the new data
    // entries.

    const dataSeries: locApi.UiJsonOutputExternalDataSeries[] = [];
    const data: locApi.UiJsonOutputData[] = [];
    const dataIdToExternalDataId = new Map<string, string>();

    for (let columnIndex = 1; columnIndex < parsedCsv.headers.length; ++columnIndex) {
      const name = parsedCsv.headers[columnIndex] as string;
      const id = uniqueOutputDataId(name, usedOutputIds);

      dataSeries.push({
        name,
        values: new Float64Array(parsedCsv.columns[columnIndex] as number[])
      });
      data.push({
        id,
        name
      });

      const modelParameter = trimmedModelParameters[columnIndex - 1];

      for (const outputData of actualUiJson.value.output.data) {
        if (outputData.name === modelParameter) {
          dataIdToExternalDataId.set(outputData.id, id);

          break;
        }
      }
    }

    if (!actualUiJson.value.output.externalData) {
      // Initialise the external data array if it doesn't already exist.

      actualUiJson.value.output.externalData = [];
    }

    actualUiJson.value.output.externalData.push({
      data,
      dataSeries,
      description: `External data ${csvHash}`,
      voiExpression: voiExpression?.trim() || 'voi',
      voiValues: new Float64Array(parsedCsv.columns[0] as number[])
    });

    // Go through the plots' main trace and additional traces and add a corresponding trace where the original model
    // parameters are replaced with their corresponding external data. If an original trace has no corresponding
    // external data then no corresponding trace is added.

    for (let plotIndex = 0; plotIndex < actualUiJson.value.output.plots.length; ++plotIndex) {
      const plot = actualUiJson.value.output.plots[plotIndex];

      if (!plot) {
        continue;
      }

      // Initialise the additional traces array if it doesn't already exist.

      if (!plot.additionalTraces) {
        plot.additionalTraces = [];
      }

      // Use a set of trace keys to determine whether a candidate trace already exists or not.

      const traceKey = (x: string, y: string): string => {
        return `${x}::${y}`;
      };
      const originalSimulationKeys = new Set<string>();
      const originalAdditionalTraceCount =
        nbOfOriginalAdditionalTracesInPlots[plotIndex] ?? plot.additionalTraces.length;

      originalSimulationKeys.add(traceKey(plot.xValue, plot.yValue));

      for (let additionalTraceIndex = 0; additionalTraceIndex < originalAdditionalTraceCount; ++additionalTraceIndex) {
        const additionalTrace = plot.additionalTraces[additionalTraceIndex];

        if (!additionalTrace) {
          continue;
        }

        originalSimulationKeys.add(traceKey(additionalTrace.xValue, additionalTrace.yValue));
      }

      // Retrieve the candidate traces for this plot.

      const candidateTraces: Array<{ xValue: string; yValue: string }> = [
        {
          xValue: plot.xValue,
          yValue: plot.yValue
        }
      ];

      for (let additionalTraceIndex = 0; additionalTraceIndex < originalAdditionalTraceCount; ++additionalTraceIndex) {
        const additionalTrace = plot.additionalTraces[additionalTraceIndex];

        if (!additionalTrace) {
          continue;
        }

        candidateTraces.push({
          xValue: additionalTrace.xValue,
          yValue: additionalTrace.yValue
        });
      }

      // Go through the candidate traces and add corresponding external data based traces where possible.

      for (let candidateTraceIndex = 0; candidateTraceIndex < candidateTraces.length; ++candidateTraceIndex) {
        const candidateTrace = candidateTraces[candidateTraceIndex];

        if (!candidateTrace) {
          continue;
        }

        // Make sure that the candidate trace is not one of our original traces (i.e. no replacements were made).

        const externalX = replaceWithExternalDataIds(candidateTrace.xValue, dataIdToExternalDataId);
        const externalY = replaceWithExternalDataIds(candidateTrace.yValue, dataIdToExternalDataId);

        if (originalSimulationKeys.has(traceKey(externalX, externalY))) {
          continue;
        }

        // Add an additional trace for externalValue.

        plot.additionalTraces.push({
          xValue: externalX,
          yValue: externalY
        });
      }
    }

    // Update our simulation.

    updateSimulation();

    addedExternalDataHashes.add(csvHash);

    return Promise.resolve(addedEvent());
  } finally {
    inFlightExternalDataHashes.delete(csvHash);
  }
};

// A helper function to retrieve simulation data for one or more model parameters.

const simulationData = (modelParameters: string[]): Promise<OpenCORSimulationDataEvent> => {
  const simulationDataResult = common.emptySimulationData(modelParameters);

  if (!simulationOnly.value) {
    return Promise.resolve({
      type: 'issue',
      simulationData: simulationDataResult,
      issues: ['The exposed simulationData() method is only available in simulation-only mode.']
    });
  }

  // Make sure that our instance task holds the data of a simulation run that has successfully completed.
  // Note: our instance task refers to the instance of our current simulation run, which data is incomplete while it is
  //       running (or if it failed). We emit a simulationData event once a simulation run has successfully completed
  //       (see runSimulation()), so the caller will then be able to retrieve the complete data.

  if (!simulationDataAvailable) {
    return Promise.resolve({
      type: 'issue',
      simulationData: simulationDataResult,
      issues: isSimulating.value
        ? ['A simulation is running. Its data will be available once it has completed.']
        : simulationIssues.value.length
          ? [
              'The last simulation run did not complete successfully.',
              ...simulationIssues.value
                .filter((issue) => issue.type !== locApi.IssueType.INFORMATION)
                .map((issue) => issue.description)
            ]
          : ['No simulation data is available yet.']
    });
  }

  if (!instanceTask) {
    return Promise.resolve({
      type: 'issue',
      simulationData: simulationDataResult,
      issues: ['No SED-ML instance task available.']
    });
  }

  const task = instanceTask as locSedApi.SedInstanceTask;
  const issueMessages: string[] = [];

  for (const modelParameter of modelParameters) {
    const info = simulationDataInfo(task, modelParameter === 'VOI' ? task.voiName() : modelParameter);

    if (locCommon.isNoSimulationDataInfo(info)) {
      issueMessages.push(`No simulation data information was found for model parameter "${modelParameter}".`);

      continue;
    }

    try {
      simulationDataResult[modelParameter] = simulationDataValue(task, info);
    } catch (error: unknown) {
      issueMessages.push(`Error for model parameter "${modelParameter}": ${common.formatError(error)}`);
    }
  }

  if (issueMessages.length) {
    return Promise.resolve({
      type: 'issue',
      simulationData: simulationDataResult,
      issues: issueMessages
    });
  }

  return Promise.resolve({
    type: 'updated',
    simulationData: simulationDataResult,
    issues: []
  });
};

// Exposed methods.

defineExpose({
  // Simulation-only methods.

  addExternalData,
  simulationData
});

// Update (initialise) our interactive UI..

updateUi();

// Watch for changes to our UI JSON and reset the compiled expressions when it changes, as well as keeping track of the
// number of additional traces in each plot.

let nbOfOriginalAdditionalTracesInPlots: number[] = [];

vue.watch(
  () => actualUiJson.value,
  () => {
    mathEval.resetCompiledExpressions();

    nbOfOriginalAdditionalTracesInPlots = actualUiJson.value.output.plots.map((plot: locUiJsonApi.UiJsonOutputPlot) => {
      return plot.additionalTraces?.length ?? 0;
    });
  },
  { deep: true, immediate: true }
);

// A helper function to determine the tolerance to use when checking whether a VOI value is within a VOI range, so that
// a VOI value that is only a few ULPs off a bound of that range (e.g., the last VOI value of our simulation, if it is
// computed from a fractional point interval) is considered to be on that bound.
// Note: our tolerance is relative to the span of that range rather than to the magnitude of its bounds. Otherwise, it
//       would be much more than a few ULPs for a VOI range that is far from zero (e.g., about 1.7 s for a VOI that is
//       an epoch timestamp in seconds). However, a ULP of a bound may be bigger than a tolerance that is relative to a
//       span that is very small compared to the magnitude of its bounds, hence our tolerance is at least a few ULPs.

const VOI_RELATIVE_TOLERANCE = 1e-9;
const VOI_ULPS_TOLERANCE = 4;

const voiTolerance = (min: number, max: number): number => {
  return Math.max(
    VOI_RELATIVE_TOLERANCE * (max - min),
    VOI_ULPS_TOLERANCE * Number.EPSILON * Math.max(Math.abs(min), Math.abs(max))
  );
};

// A helper function to interpolate external data values at the VOI values of our simulation.
// Note: a VOI value that is outside the VOI range of our input data, but within tolerance of it (see voiTolerance()),
//       is clamped to that range.

const externalDataValues = (voi: math.FloatArray, externalDataMapping: ExternalDataValues): math.FloatArray => {
  const voiLength = voi.length;
  const res = new Float64Array(voiLength);
  const { x, y } = externalDataMapping;
  const inputLength = Math.min(x.length, y.length);

  if (inputLength < 2) {
    // Not enough VOI samples to interpolate.

    res.fill(Number.NaN);

    return res;
  }

  // Determine whether we can use the input data as is (i.e. finite and strictly increasing X values) for interpolation
  // or whether we need to normalise it first (i.e. filter, sort and deduplicate the input data before interpolation).
  // Note: strictly increasing X values can only be infinite at their ends (i.e. a first X value of -Infinity and/or a
  //       last X value of +Infinity) and cannot be NaN (since a comparison with NaN is always false), hence we only
  //       need to check that the first and last X values are finite.

  let useInputAsIs = Number.isFinite(x[0]) && Number.isFinite(x[inputLength - 1]);

  for (let i = 1; i < inputLength && useInputAsIs; ++i) {
    useInputAsIs = (x[i] as number) > (x[i - 1] as number);
  }

  let normalisedX: math.FloatArray;
  let normalisedY: math.FloatArray;
  let normalisedLength = inputLength;

  if (useInputAsIs) {
    normalisedX = x;
    normalisedY = y;
  } else {
    // Note #1: we ignore the input data whose X value is NaN (e.g., the VOI value of some external data whose VOI
    //          expression results in NaN for it, such as sqrt(voi) for a negative VOI value). Indeed, a comparison with
    //          NaN is always false, so our input data would otherwise not be properly sorted, which means that we would
    //          interpolate using the wrong segments, if at all (i.e. if our first or last X value was to end up being
    //          NaN).
    // Note #2: we also ignore the input data whose X value is infinite (e.g., the VOI value of some external data whose
    //          VOI expression results in -Infinity for it, such as log(voi) for a VOI value of zero). Indeed, our
    //          tolerance would otherwise be infinite (see voiTolerance()), which means that every VOI value would be
    //          considered to be within the VOI range of our input data and therefore be clamped to it, i.e. our input
    //          data would be extrapolated beyond its first or last finite X value rather than result in NaN there.

    const sortedIndices: number[] = [];

    for (let i = 0; i < inputLength; ++i) {
      if (Number.isFinite(x[i])) {
        sortedIndices.push(i);
      }
    }

    sortedIndices.sort((index1, index2) => {
      return (x[index1] as number) - (x[index2] as number);
    });

    const sortedX = new Float64Array(sortedIndices.length);
    const sortedY = new Float64Array(sortedIndices.length);
    let count = 0;

    for (let i = 0; i < sortedIndices.length; ++i) {
      const index = sortedIndices[i] as number;
      const xValue = x[index] as number;
      const yValue = y[index] as number;

      if (count === 0 || xValue !== sortedX[count - 1]) {
        sortedX[count] = xValue;
        sortedY[count] = yValue;

        ++count;
      } else {
        // If VOI has duplicate X values then keep the last value.

        sortedY[count - 1] = yValue;
      }
    }

    if (count < 2) {
      res.fill(Number.NaN);

      return res;
    }

    normalisedX = count === sortedX.length ? sortedX : sortedX.slice(0, count);
    normalisedY = count === sortedY.length ? sortedY : sortedY.slice(0, count);

    normalisedLength = count;
  }

  // Precompute segment coefficients once and then evaluate with either a sweep (sorted VOI) or binary search (unsorted
  // VOI).

  const segmentCount = normalisedLength - 1;
  const segmentSlope = new Float64Array(segmentCount);

  for (let i = 0; i < segmentCount; ++i) {
    const deltaX = (normalisedX[i + 1] as number) - (normalisedX[i] as number);

    segmentSlope[i] = deltaX > 0 ? ((normalisedY[i + 1] as number) - (normalisedY[i] as number)) / deltaX : Number.NaN;
    // Note: deltaX should always be greater than zero due to the checks above, but we add a safeguard against division
    //       by zero just in case.
  }

  // Determine whether our VOI values are increasing, in which case we can use a sweep rather than a binary search.
  // Note: a comparison with NaN is always false, so we compare a VOI value with the last VOI value that wasn't NaN
  //       rather than with the previous one. Otherwise, some VOI values that go backwards right after a NaN value
  //       (e.g., the VOI values of some external data that consists of several sweeps separated by a NaN value) would
  //       be considered as increasing, and our sweep (which only ever moves forwards) would then use the wrong segment.

  let isVoiIncreasing = true;
  let lastVoiValue = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < voiLength; ++i) {
    const voiValue = voi[i] as number;

    if (Number.isNaN(voiValue)) {
      continue;
    }

    if (voiValue < lastVoiValue) {
      isVoiIncreasing = false;

      break;
    }

    lastVoiValue = voiValue;
  }

  const xFirst = normalisedX[0] as number;
  const xLast = normalisedX[normalisedLength - 1] as number;
  const xTolerance = voiTolerance(xFirst, xLast);

  if (isVoiIncreasing) {
    let j = 0;

    for (let i = 0; i < voiLength; ++i) {
      const rawVoiValue = voi[i] as number;

      if (!(rawVoiValue >= xFirst - xTolerance && rawVoiValue <= xLast + xTolerance)) {
        res[i] = Number.NaN;

        continue;
      }

      const voiValue = Math.min(Math.max(rawVoiValue, xFirst), xLast);

      while (j + 1 < normalisedLength && (normalisedX[j + 1] as number) < voiValue) {
        ++j;
      }

      const slope = segmentSlope[j] as number;

      if (!Number.isFinite(slope)) {
        res[i] = Number.NaN;

        continue;
      }

      res[i] = (normalisedY[j] as number) + (voiValue - (normalisedX[j] as number)) * slope;
    }
  } else {
    for (let i = 0; i < voiLength; ++i) {
      const rawVoiValue = voi[i] as number;

      if (!(rawVoiValue >= xFirst - xTolerance && rawVoiValue <= xLast + xTolerance)) {
        res[i] = Number.NaN;

        continue;
      }

      const voiValue = Math.min(Math.max(rawVoiValue, xFirst), xLast);

      // Binary search for the enclosing segment index j where x[j] <= voiValue <= x[j + 1].

      let low = 0;
      let high = normalisedLength - 1;

      while (low + 1 < high) {
        const mid = Math.floor(0.5 * (low + high));

        if ((normalisedX[mid] as number) <= voiValue) {
          low = mid;
        } else {
          high = mid;
        }
      }

      const slope = segmentSlope[low] as number;

      if (!Number.isFinite(slope)) {
        res[i] = Number.NaN;

        continue;
      }

      res[i] = (normalisedY[low] as number) + (voiValue - (normalisedX[low] as number)) * slope;
    }
  }

  return res;
};

// The instances that are currently being run.

const runningInstances = new Set<locApi.SedInstance>();

// A helper function to dispose of an instance that we no longer need, i.e. release it, unless a simulation run is still
// waiting on it, in which case we stop that simulation run (since its results are going to be stale anyway) and let it
// release the instance once it is done with it (see runSimulation()).

const disposeInstance = (oldInstance: locApi.SedInstance): void => {
  if (!runningInstances.has(oldInstance)) {
    oldInstance.release();

    return;
  }

  if (oldInstance.status() !== locSedApi.SedInstanceStatus.IDLE) {
    oldInstance.stopRun();
  }
};

// A helper function to reinstantiate our instance.
// Note: we instantiate our document before disposing of our previous instance. Indeed, if instantiating our document
//       fails (e.g., if libOpenCOR throws an exception), then we would otherwise be left with a released instance,
//       which would make all our future simulation runs fail, as well as our unmounting.

const reinstantiateInstance = (): locApi.SedInstance => {
  // Note: an instance has no tasks if it has issues (e.g., if the number of steps of its simulation is not strictly
  //       positive), in which case we must not retrieve its (non-existent) task since using it would fail (e.g., when
  //       rendering the unit of the variable of integration). Our simulation run will report the issues of the instance
  //       instead (see runSimulation()).

  const newInstance = document.instantiate();
  let newInstanceTask: locApi.SedInstanceTask | null = null;

  try {
    if (!newInstance.hasIssues()) {
      newInstanceTask = newInstance.task(0);
    }
  } catch (error: unknown) {
    newInstance.release();

    throw error;
  }

  const oldInstance = instance;

  instance = newInstance;
  instanceTask = newInstanceTask;

  // Dispose of our previous instance.
  // Note: failing to do so (e.g., if libOpenCOR throws an exception while stopping the simulation run that is waiting
  //       on it) must not prevent our new instance from being used.

  if (oldInstance) {
    try {
      disposeInstance(oldInstance);
    } catch (error: unknown) {
      console.error('OpenCOR: an error occurred while disposing of a simulation instance:', common.formatError(error));
    }
  }

  return newInstance;
};

// Run the interactive simulation.
// Note: this is called by updateSimulation(), which takes care of keeping track of the fact that we are simulating.

const runSimulation = async (currentSimulationGeneration: number): Promise<void> => {
  // Make sure that the view is usable, i.e. that we have a model and an instance.

  if (!model || !instance) {
    return;
  }

  // Our simulation data is about to be updated, so it won't be available until this simulation run has successfully
  // completed (see simulationData()).

  simulationDataAvailable = false;

  // Stop the current simulation if it is still running or paused.

  if (instance.status() !== locSedApi.SedInstanceStatus.IDLE) {
    instance.stopRun();
  }

  // Check if we have been superseded by a newer call.

  if (currentSimulationGeneration !== simulationGeneration) {
    return;
  }

  // Create a scope for the model using the current input values.

  const modelScope: math.ExpressionScope = {};

  for (let i = 0; i < actualUiJson.value.input.length; ++i) {
    const input = actualUiJson.value.input[i];

    if (input) {
      modelScope[input.id] = inputValues.value[i] as number;
    }
  }

  // The issues of this simulation run, if any.
  // Note: we only replace our current issues once we know the outcome of this simulation run, so that they don't get
  //       cleared and then shown again (and our plots shown and then hidden again) every time an input is changed.

  const issues: locApi.Issue[] = [];

  // Show/hide the input widgets.

  for (let i = 0; i < actualUiJson.value.input.length; ++i) {
    const input = actualUiJson.value.input[i];

    if (input) {
      try {
        showInput.value[i] = Boolean(mathEval.evaluate(input.visible ?? 'true', modelScope));
      } catch (error: unknown) {
        showInput.value[i] = false;

        issues.push({
          type: locApi.IssueType.ERROR,
          description: `An error occurred while evaluating the visible condition of simulation input '${input.name}' (${common.formatMessage(common.formatError(error), false)}).`
        });
      }
    }
  }

  // Evaluate the model changes.

  const modelChanges = evaluateModelChanges(actualUiJson.value.parameters, modelScope, issues);

  // Make sure that we haven't come across any issues so far.

  if (issues.length) {
    addInformationIssue(issues);

    simulationIssues.value = issues;

    return;
  }

  // Check if we have been superseded by a newer call while we were setting up the model.

  if (currentSimulationGeneration !== simulationGeneration) {
    return;
  }

  // Use our instance as is if it has yet to be run and was instantiated with the same model changes (e.g., for our
  // first simulation run), otherwise apply the model changes and create a fresh instance for the new simulation run.
  // Note: using a fresh instance ensures that it picks up the latest model changes and avoids reusing an instance which
  //       internal state may have been corrupted by a previous cancellation.

  const modelChangesKey = JSON.stringify(modelChanges);
  let crtInstance = instance;

  if (!instanceIsPristine || modelChangesKey !== instanceModelChangesKey) {
    applyModelChanges(modelChanges);

    crtInstance = reinstantiateInstance();
    instanceModelChangesKey = modelChangesKey;
  }

  instanceIsPristine = false;

  // Start the simulation in a background thread and yield to the UI to keep it responsive while the simulation runs.

  if (!crtInstance.startRun()) {
    simulationIssues.value = crtInstance.hasIssues()
      ? crtInstance.issues()
      : [
          {
            type: locApi.IssueType.ERROR,
            description: 'The simulation could not be started.'
          }
        ];

    return;
  }

  runningInstances.add(crtInstance);

  // Release our instance if it has been replaced by a newer one (or if we got unmounted) while the simulation was
  // running, in which case our results are stale anyway.
  // Note: we do this even if waiting for the simulation to finish failed (e.g., if libOpenCOR threw an exception) since
  //       nothing else will release our instance (see reinstantiateInstance() and onBeforeUnmount()).

  let instanceReplaced = false;

  try {
    // Note: we only keep track of the progress of our simulation while it is running, i.e. we ignore the progress of
    //       100% that is reported once it is over and the (delayed) reset of the progress bar since our results have
    //       yet to be retrieved and plotted at that point (see onIsSimulatingChanged()).

    await vueCommon.waitWhileRunning(crtInstance, (newProgress: number) => {
      if (currentSimulationGeneration === simulationGeneration && newProgress > 0 && newProgress < 100) {
        progress.value = newProgress;
      }
    }).promise;
  } finally {
    runningInstances.delete(crtInstance);

    if (crtInstance !== instance) {
      instanceReplaced = true;

      crtInstance.release();
    }
  }

  if (instanceReplaced) {
    return;
  }

  // Check if we have been superseded by a newer call while the simulation was running.

  if (currentSimulationGeneration !== simulationGeneration) {
    return;
  }

  // Make sure that we haven't come across any issues during the simulation.

  if (crtInstance.hasIssues()) {
    simulationIssues.value = crtInstance.issues();

    return;
  }

  // Keep track of how long the simulation took, so that we can report it (see runStatus).
  // Note: retrieving it may fail (e.g., if libOpenCOR throws an exception), but this must not prevent our results from
  //       being plotted.

  try {
    lastSimulationTime = crtInstance.waitForRun();
  } catch {
    lastSimulationTime = undefined;
  }

  // A helper function to evaluate an expression within the given scope.

  const evaluateExpression = (expression: string, scope: math.ExpressionScope): math.FloatArray => {
    const res = mathEval.evaluate(expression, scope);

    if (typeof res === 'boolean') {
      return new Float64Array([res ? 1 : 0]);
    }

    if (typeof res === 'number') {
      return new Float64Array([res]);
    }

    return res;
  };

  // Interpolate any external data at the VOI values of our simulation and add the interpolated values to our scope.
  // Note #1: we also keep track of the VOI values and data series of our external data, so that a trace that uses some
  //          external data can be plotted at the points of that external data (see externalDataSamples()).
  // Note #2: with the WASM version of libOpenCOR, the VOI values are a view of the WASM heap, so we copy them, like we
  //          do for the simulation data (see simulationDataValue()). The WASM heap is currently a SharedArrayBuffer, so
  //          the view doesn't get detached when the WASM heap grows, but it would (resulting in all-NaN traces) if
  //          libOpenCOR was ever built without shared memory. With the C++ version of libOpenCOR, we own a copy.
  // Note #3: we only retrieve the VOI values of our simulation if some external data is used by our plots since they
  //          are not needed otherwise and retrieving them means copying them (see Note #2 above), which is costly for a
  //          simulation that has a lot of data points, all the more so since our simulation is run every time one of
  //          our simulation inputs changes.

  // Determine the data IDs (i.e. model and external data IDs) that are used by our plots.
  // Note: the identifiers of an expression also include the names of the functions and constants that it uses, but a
  //       data ID cannot be one of those names (see math.isReservedName()), so they never get mistaken for data IDs.

  const usedDataIds = new Set<string>();

  for (const plot of actualUiJson.value.output.plots) {
    const expressions = [plot.xValue, plot.yValue];

    for (const additionalTrace of plot.additionalTraces ?? []) {
      expressions.push(additionalTrace.xValue, additionalTrace.yValue);
    }

    for (const expression of expressions) {
      for (const identifier of math.expressionIdentifiers(expression ?? '')) {
        usedDataIds.add(identifier);
      }
    }
  }

  // Determine the external data files that are used by our plots.
  // Note: an external data file that is not used by any of our plots is skipped, so that an issue with it (e.g., a VOI
  //       expression that doesn't result in one VOI value per data point) doesn't prevent our plots from being shown.

  const usedExternalData = (actualUiJson.value.output.externalData ?? []).filter((externalDataItem) =>
    externalDataItem.data.some((dataItem) => usedDataIds.has(dataItem.id))
  );

  const simulationVoi =
    instanceTask && usedExternalData.length
      ? locApi.cppVersion()
        ? instanceTask.voi()
        : new Float64Array(instanceTask.voi())
      : common.EMPTY_FLOAT64_ARRAY;
  const externalDataIdToSamples = new Map<string, ExternalDataSamples>();

  // A helper function to mask (i.e. set to NaN) the values of some external data whose VOI values are outside the VOI
  // range of our simulation. This ensures that a trace that uses only external data is plotted over the same VOI range
  // as a trace that also uses model values (which are NaN outside the VOI range of our simulation, see
  // externalDataValues()), and that it doesn't widen the range of any synced axis. It also ensures that such a trace is
  // plotted over the same VOI range whether it is plotted at the points of its external data (see
  // externalDataSamples()) or as a line, like all traces were before, since it is then evaluated using the values of
  // that external data interpolated at the VOI values of our simulation, which are NaN outside that range.

  const simulationVoiFirst = simulationVoi.length ? (simulationVoi[0] as number) : Number.NaN;
  const simulationVoiLast = simulationVoi.length ? (simulationVoi[simulationVoi.length - 1] as number) : Number.NaN;
  const simulationVoiMin = Math.min(simulationVoiFirst, simulationVoiLast);
  const simulationVoiMax = Math.max(simulationVoiFirst, simulationVoiLast);
  const simulationVoiTolerance = voiTolerance(simulationVoiMin, simulationVoiMax);

  const isWithinSimulationVoiRange = (voiValue: number | undefined): boolean => {
    // Note #1: a VOI value that is within tolerance of the VOI range of our simulation (see voiTolerance()) is
    //          considered to be within that range, so that a measurement taken exactly at the starting or ending point
    //          of our simulation is still plotted.
    // Note #2: a comparison with NaN is always false, so a missing or NaN VOI value (or an empty simulation VOI) is
    //          considered to be outside that range.

    return (
      voiValue !== undefined &&
      voiValue >= simulationVoiMin - simulationVoiTolerance &&
      voiValue <= simulationVoiMax + simulationVoiTolerance
    );
  };

  const maskedExternalDataValues = (voi: math.FloatArray, values: math.FloatArray): math.FloatArray => {
    const res = new Float64Array(values);

    for (let i = 0; i < res.length; ++i) {
      if (!isWithinSimulationVoiRange(voi[i])) {
        res[i] = Number.NaN;
      }
    }

    return res;
  };

  // A helper function to get the number of samples of some external data that are not masked (see
  // maskedExternalDataValues()), i.e. whose VOI value is within the VOI range of our simulation.

  const nbOfUnmaskedExternalDataSamples = (voi: math.FloatArray): number => {
    let res = 0;

    for (let i = 0; i < voi.length; ++i) {
      if (isWithinSimulationVoiRange(voi[i])) {
        ++res;
      }
    }

    return res;
  };

  if (instanceTask) {
    for (const externalDataItem of usedExternalData) {
      try {
        const voiValues = externalDataItem.voiValues;
        const voiExpression = externalDataItem.voiExpression?.trim();
        const externalDataItemVoi =
          !voiExpression || voiExpression === 'voi' ? voiValues : evaluateExpression(voiExpression, { voi: voiValues });

        // Make sure that we have one VOI value per data point, which is not the case if the VOI expression doesn't use
        // the VOI values of the external data file (e.g., 1000 rather than 1000*voi), in which case it results in one
        // VOI value. We would otherwise mask all but the first data point (see maskedExternalDataValues()), and that
        // without reporting anything.

        if (externalDataItemVoi.length !== voiValues.length) {
          issues.push({
            type: locApi.IssueType.ERROR,
            description: `The VOI expression '${externalDataItem.voiExpression}' of an external data file must result in one VOI value per data point (i.e. ${voiValues.length}, not ${externalDataItemVoi.length}).`
          });

          continue;
        }

        const requiredSeriesNames = new Set<string>();

        for (const dataItem of externalDataItem.data) {
          requiredSeriesNames.add(dataItem.name);
        }

        const externalDataSeries: Record<string, math.FloatArray> = Object.create(null);

        for (const externalDataSerie of externalDataItem.dataSeries) {
          if (requiredSeriesNames.has(externalDataSerie.name)) {
            externalDataSeries[externalDataSerie.name] = externalDataSerie.values;
          }
        }

        const samples: ExternalDataSamples = {
          voi: externalDataItemVoi,
          values: Object.create(null),
          nbOfUnmaskedSamples: nbOfUnmaskedExternalDataSamples(externalDataItemVoi)
        };

        for (const dataItem of externalDataItem.data) {
          const externalDataSerie = externalDataSeries[dataItem.name];

          if (externalDataSerie) {
            modelScope[dataItem.id] = externalDataValues(simulationVoi, {
              x: externalDataItemVoi,
              y: externalDataSerie
            });

            samples.values[dataItem.id] = maskedExternalDataValues(externalDataItemVoi, externalDataSerie);

            externalDataIdToSamples.set(dataItem.id, samples);
          }
        }
      } catch (error: unknown) {
        issues.push({
          type: locApi.IssueType.ERROR,
          description: `An error occurred while evaluating the VOI expression '${externalDataItem.voiExpression}' of an external data file (${common.formatMessage(common.formatError(error), false)}).`
        });
      }
    }
  }

  // Make sure that we haven't come across any issues so far.

  if (issues.length) {
    addInformationIssue(issues);

    simulationIssues.value = issues;

    return;
  }

  // Update our mapping of data IDs to simulation data information.

  idToInfo.clear();

  actualUiJson.value.output.data.forEach((data: locApi.UiJsonOutputData) => {
    if (data.id && instanceTask) {
      idToInfo.set(data.id, simulationDataInfo(instanceTask, data.name));
    }
  });

  // Update our scope with the latest simulation data.
  // Note: we only retrieve the simulation data that is used by our plots (see usedDataIds) since retrieving simulation
  //       data means copying it (see simulationDataValue()), which can be costly for large simulations.

  if (instanceTask) {
    for (const data of actualUiJson.value.output.data) {
      const info = idToInfo.get(data.id);

      if (info && usedDataIds.has(data.id)) {
        modelScope[data.id] = simulationDataValue(instanceTask, info).data;
      }
    }
  }

  // Evaluate the plot expressions to get the data to display.

  const normaliseFloat64Arrays = (
    x: math.FloatArray,
    y: math.FloatArray
  ): { x: math.FloatArray; y: math.FloatArray } => {
    // Return the arrays as they are if they are of the same length.

    if (x.length === y.length) {
      return {
        x,
        y
      };
    }

    // If one of the arrays is of length 1, broadcast it to the length of the other array.

    if (x.length === 1 && y.length > 1) {
      const value = x[0] as number;
      const broadcastX = new Float64Array(y.length);

      broadcastX.fill(value);

      return {
        x: broadcastX,
        y
      };
    }

    if (y.length === 1 && x.length > 1) {
      const value = y[0] as number;
      const broadcastY = new Float64Array(x.length);

      broadcastY.fill(value);

      return {
        x,
        y: broadcastY
      };
    }

    // We can't reconcile the lengths of these arrays, so fall back to the minimum length, which preserves as many valid
    // (x, y) pairs as possible.

    const minLength = Math.min(x.length, y.length);

    return {
      x: x.slice(0, minLength),
      y: y.slice(0, minLength)
    };
  };

  // A helper function to evaluate the X and Y values of a trace at the points of the external data that it uses, if
  // any, i.e. using the values of that external data as they are (except outside the VOI range of our simulation, see
  // maskedExternalDataValues()) and interpolating the values of our model at the VOI values of that external data. This
  // means that such a trace can be plotted using markers (see externalDataTraceStyle()) at the points of that external
  // data rather than as a line that goes through its values interpolated at the VOI values of our simulation, which
  // would look like many more points than were actually measured.
  // Note #1: a trace that uses the external data of several files is not evaluated at the points of any of them (since
  //          those files may have different VOI values), so it is plotted as a line, like any other trace.
  // Note #2: a trace that would have fewer than two points, be it because the external data that it uses has fewer than
  //          two samples within the VOI range of our simulation (e.g., a simulation that is shorter than the sampling
  //          interval of that external data) or because its X or Y value is not finite at the other samples (e.g.,
  //          sqrt(d1) where d1 is negative), is not evaluated at the points of that external data either (since it
  //          would otherwise be plotted using one marker, if any), so it is plotted as a line, like any other trace.
  // Note #3: the values of our model are interpolated at most once for a given external data file.
  // Note #4: should an expression fail to be evaluated at the points of some external data, then its trace is plotted
  //          as a line, like any other trace, since it is then evaluated at the VOI values of our simulation, which
  //          reports any issue with it or, if there is none, warns about our failure in the console (see traceData()).
  // Note #5: the identifiers of an expression also include the names of the functions and constants that it uses, but a
  //          data ID cannot be one of those names (see math.isReservedName()), so a trace that uses only model values
  //          (e.g., sin(V)) is never mistaken for one that uses some external data.
  // Note #6: a trace gets the same values at the points of some external data as at the VOI values of our simulation
  //          only because all the functions that an expression can use are element-wise (see ALLOWED_FUNCTIONS in
  //          math.ts), e.g., max(V) fails while max(V, d1) works.

  const interpolatedModelValues = new Map<ExternalDataSamples, Map<string, math.FloatArray>>();

  const externalDataSamples = (
    xValue: string,
    yValue: string
  ): { x: math.FloatArray; y: math.FloatArray } | { error: unknown } | undefined => {
    const identifiers = new Set([...math.expressionIdentifiers(xValue), ...math.expressionIdentifiers(yValue)]);
    let samples: ExternalDataSamples | undefined;

    for (const identifier of identifiers) {
      const identifierSamples = externalDataIdToSamples.get(identifier);

      if (identifierSamples) {
        if (samples && samples !== identifierSamples) {
          return undefined;
        }

        samples = identifierSamples;
      }
    }

    if (!samples || samples.nbOfUnmaskedSamples < 2) {
      return undefined;
    }

    let modelValues = interpolatedModelValues.get(samples);

    if (!modelValues) {
      modelValues = new Map<string, math.FloatArray>();

      interpolatedModelValues.set(samples, modelValues);
    }

    const scope: math.ExpressionScope = {};

    for (const identifier of identifiers) {
      const externalValues = samples.values[identifier];

      if (externalValues) {
        scope[identifier] = externalValues;

        continue;
      }

      if (!Object.hasOwn(modelScope, identifier)) {
        continue;
      }

      const value = modelScope[identifier] as number | math.FloatArray;

      if (typeof value === 'number') {
        scope[identifier] = value;

        continue;
      }

      let modelValue = modelValues.get(identifier);

      if (!modelValue) {
        modelValue = externalDataValues(samples.voi, {
          x: simulationVoi,
          y: value
        });

        modelValues.set(identifier, modelValue);
      }

      scope[identifier] = modelValue;
    }

    try {
      const res = normaliseFloat64Arrays(evaluateExpression(xValue, scope), evaluateExpression(yValue, scope));

      // Make sure that we have at least two points to plot (see Note #2 above).

      let nbOfPoints = 0;

      for (let i = 0; i < res.x.length && nbOfPoints < 2; ++i) {
        if (Number.isFinite(res.x[i]) && Number.isFinite(res.y[i])) {
          ++nbOfPoints;
        }
      }

      return nbOfPoints < 2 ? undefined : res;
    } catch (error: unknown) {
      return { error };
    }
  };

  // A helper function to get the style of a trace, i.e. markers without a line for a trace that is plotted at the
  // points of some external data (see externalDataSamples()) and a line otherwise.

  const externalDataTraceStyle = (isExternalDataTrace: boolean): Pick<PlotTrace, 'line' | 'marker'> => {
    return isExternalDataTrace
      ? {
          line: { type: 'none', color: colors.DEFAULT_COLOR },
          marker: {}
        }
      : {
          line: { color: colors.DEFAULT_COLOR }
        };
  };

  // A helper function to evaluate the X and Y values of a trace, i.e. at the points of the external data that it uses,
  // if any (see externalDataSamples()), and at the VOI values of our simulation otherwise, reporting any issue with it.
  // Note: a trace is evaluated at the VOI values of our simulation only if it cannot be evaluated at the points of some
  //       external data, so that we don't evaluate it twice (and throw one of the results away).

  const traceData = (
    xValue: string,
    yValue: string,
    traceNumber: number,
    plotNumber: number
  ): { x: math.FloatArray; y: math.FloatArray; isExternalDataTrace: boolean } => {
    const externalData = externalDataSamples(xValue, yValue);

    if (externalData && !('error' in externalData)) {
      return { ...externalData, isExternalDataTrace: true };
    }

    const nbOfIssues = issues.length;
    let x: math.FloatArray = common.EMPTY_FLOAT64_ARRAY;

    try {
      x = evaluateExpression(xValue, modelScope);
    } catch (error: unknown) {
      issues.push({
        type: locApi.IssueType.ERROR,
        description: `An error occurred while evaluating the X value of trace ${traceNumber} of plot ${plotNumber} (${common.formatMessage(common.formatError(error), false)}).`
      });
    }

    let y: math.FloatArray = common.EMPTY_FLOAT64_ARRAY;

    try {
      y = evaluateExpression(yValue, modelScope);
    } catch (error: unknown) {
      issues.push({
        type: locApi.IssueType.ERROR,
        description: `An error occurred while evaluating the Y value of trace ${traceNumber} of plot ${plotNumber} (${common.formatMessage(common.formatError(error), false)}).`
      });
    }

    // Let people know, albeit only in the console, if our trace could be evaluated at the VOI values of our simulation
    // but not at the points of its external data since it would otherwise be plotted as a line without any explanation.
    // Note: we don't report this as an issue since doing so would replace all our plots with our issues while our trace
    //       can still be plotted. Also, should our trace not be evaluable at the VOI values of our simulation either,
    //       then the corresponding issue has already been reported (see above).

    if (externalData && issues.length === nbOfIssues) {
      console.warn(
        `OpenCOR: trace ${traceNumber} of plot ${plotNumber} could not be evaluated at the points of its external data, so it is plotted as a line:`,
        common.formatError(externalData.error)
      );
    }

    return { ...normaliseFloat64Arrays(x, y), isExternalDataTrace: false };
  };

  const newLiveData: PlotData[] = [];

  for (let i = 0; i < actualUiJson.value.output.plots.length; ++i) {
    const plot = actualUiJson.value.output.plots[i];

    if (!plot) {
      newLiveData[i] = {
        xAxis: { title: '' },
        yAxis: { title: '' },
        traces: []
      };

      continue;
    }

    const mainTraceData = traceData(plot.xValue, plot.yValue, 1, i + 1);

    const traces: PlotTrace[] = [
      {
        traceId: `plot_${i}::trace_0`,
        name: vueCommon.traceName(plot.name, plot.xValue, plot.yValue),
        xValue: plot.xValue,
        x: mainTraceData.x,
        yValue: plot.yValue,
        y: mainTraceData.y,
        ...externalDataTraceStyle(mainTraceData.isExternalDataTrace)
      }
    ];

    for (
      let additionalTraceIndex = 0;
      additionalTraceIndex < (plot.additionalTraces ?? []).length;
      ++additionalTraceIndex
    ) {
      const additionalTrace = plot.additionalTraces?.[additionalTraceIndex];

      if (!additionalTrace) {
        continue;
      }

      const additionalTraceData = traceData(
        additionalTrace.xValue,
        additionalTrace.yValue,
        additionalTraceIndex + 2,
        i + 1
      );

      traces.push({
        traceId: `plot_${i}::trace_${additionalTraceIndex + 1}`,
        name: vueCommon.traceName(additionalTrace.name, additionalTrace.xValue, additionalTrace.yValue),
        xValue: additionalTrace.xValue,
        x: additionalTraceData.x,
        yValue: additionalTrace.yValue,
        y: additionalTraceData.y,
        ...externalDataTraceStyle(additionalTraceData.isExternalDataTrace)
      });
    }

    // Our axis titles come from our UI JSON file, so, like our trace names, they may contain a little HTML (e.g.,
    // "<i>I<sub>Na</sub></i> (pA/pF)"). This is why we don't escape them, unlike in the Simulation Experiment standard
    // view where they are the names of model variables, and let our plot sanitise them instead.

    newLiveData[i] = {
      xAxis: { title: plot.xAxisTitle },
      yAxis: { title: plot.yAxisTitle },
      traces
    };
  }

  liveData.value = newLiveData;

  // Make sure that we haven't come across any issues so far.

  if (issues.length) {
    addInformationIssue(issues);

    simulationIssues.value = issues;

    return;
  }

  // We have no issues, so let people know that the simulation data has been updated.

  simulationIssues.value = [];
  simulationDataAvailable = true;

  emit('simulationData');
};

const updateSimulation = async (): Promise<void> => {
  // Make sure that the view is usable, i.e. that we have a model and an instance, and that there are no issues with the
  // UI JSON.
  // Note: we may have been called to continue an input simulation update (see startInputSimulationUpdate()), in which
  //       case we are still considered to be simulating (see below), so we make sure that we are not anymore. This is
  //       safe since no simulation can be running if we have no model or instance, or if our UI JSON has issues (any
  //       simulation run gets cancelled when our settings are changed, see onSettingsOk()).

  if (!model || !instance || uiJsonIssues.value.length) {
    isSimulating.value = false;

    return;
  }

  // Increment the simulation generation so that we can cancel any previous simulation runs that are still in progress.

  const currentSimulationGeneration = ++simulationGeneration;

  // Run the simulation, keeping track of the fact that we are simulating, and report any unexpected error (e.g., an
  // exception thrown by libOpenCOR) as a simulation issue rather than leave us in a simulating state forever.
  // Note #1: only the latest simulation run gets to report an error and to say that we are no longer simulating since
  //          an older one has been superseded and the latest one is still in charge.
  // Note #2: if an input has changed while we were running (see onInputChange()), then another simulation run is about
  //          to start (see startInputSimulationUpdate()), so we are still simulating.
  // Note #3: a previous run may have just been cancelled (see cancelSimulation()), in which case we may still be
  //          considered as simulating by onIsSimulatingChanged() (since it is only called once our state has settled),
  //          so we make sure that our run doesn't get reported as having been cancelled.

  simulationCancellation = null;
  isSimulating.value = true;

  try {
    await runSimulation(currentSimulationGeneration);
  } catch (error: unknown) {
    if (currentSimulationGeneration === simulationGeneration) {
      simulationIssues.value = [
        {
          type: locApi.IssueType.ERROR,
          description: `An unexpected error occurred while running the simulation (${common.formatMessage(common.formatError(error), false)}).`
        }
      ];

      addInformationIssue(simulationIssues.value);
    }
  } finally {
    if (currentSimulationGeneration === simulationGeneration && !inputSimulationUpdatePending) {
      isSimulating.value = false;
    }
  }
};

// Cancel any simulation run that is in progress, as well as any pending input simulation update, either because it has
// been stopped by the user (see onStopSimulation()) or because its results would be stale anyway (e.g., because our
// settings have changed).
// Note #1: the cancelled simulation run will see that it has been superseded (see runSimulation()), so it won't report
//          its results nor say that we are no longer simulating (see updateSimulation()), hence we do the latter here.
// Note #2: we let onIsSimulatingChanged() know why we are no longer simulating, so that it doesn't report our
//          simulation as having completed (or failed), see simulationCancellation.

const cancelSimulation = (reason: 'stopped' | 'cancelled' = 'cancelled'): void => {
  ++simulationGeneration;

  if (isSimulating.value) {
    simulationCancellation = reason;
  }

  inputSimulationUpdatePending = false;
  isSimulating.value = false;

  if (instance && instance.status() !== locSedApi.SedInstanceStatus.IDLE) {
    instance.stopRun();
  }
};

// Stop our simulation, giving the keyboard focus back to the element that had it before our Stop button got it (or, if
// that element is not available anymore, to our first simulation input), should our Stop button have it when it gets
// removed (i.e. once our simulation is not slow anymore, whether it has been stopped or has completed).

const stopButtonRef = vue.useTemplateRef<{ $el: HTMLElement }>('stopButtonRef');
let elementFocusedBeforeStopButton: HTMLElement | null = null;

const onStopButtonFocus = (event: FocusEvent): void => {
  const relatedTarget = event.relatedTarget;

  if (relatedTarget instanceof HTMLElement && rootRef.value?.contains(relatedTarget)) {
    elementFocusedBeforeStopButton = relatedTarget;
  }
};

const onStopSimulation = (): void => {
  cancelSimulation('stopped');
};

vue.watch(
  slowSimulation,
  (slow: boolean) => {
    if (slow || stopButtonRef.value?.$el !== window.document.activeElement) {
      return;
    }

    const element = elementFocusedBeforeStopButton;

    elementFocusedBeforeStopButton = null;

    void vue.nextTick().then(() => {
      const activeElement = window.document.activeElement;

      if (activeElement && activeElement !== window.document.body) {
        return;
      }

      if (element?.isConnected && element.getClientRects().length && !element.matches(':disabled')) {
        element.focus();
      } else {
        simulationInputsRef.value?.querySelector<HTMLElement>('input, [tabindex="0"]')?.focus();
      }
    });
  },
  { flush: 'sync' }
);

// Runs-related event handlers

// Whether our live run can be tracked, i.e. whether its data matches our simulation inputs, which is not the case while
// our simulation is running, if it has issues, or if it was stopped (in which case our plots show the data of our
// previous run, see onIsSimulatingChanged()).

const liveRunTrackable = vue.computed<boolean>(() => {
  return !isSimulating.value && !simulationIssues.value.length && lastRun.value?.outcome !== 'stopped';
});

const onTrackRun = (): void => {
  // Make sure that there is no simulation in progress or any issue with the current simulation data. Indeed, if we were
  // to track the current run while a simulation is still running, then we would end up tracking the data of the
  // previous run while using the input values of the new run, which would result in a mismatch between the two.

  if (!liveRunTrackable.value) {
    return;
  }

  // Create a new run from the live run.
  // Note: an input id comes from the UI JSON, so it may be the name of an Object.prototype property (e.g.,
  //       "constructor" or "__proto__"), hence we use an object without a prototype.

  const inputParameters: Record<string, number> = Object.create(null);

  for (let i = 0; i < actualUiJson.value.input.length; ++i) {
    const input = actualUiJson.value.input[i];

    if (!input) {
      continue;
    }

    const inputValue = inputValues.value[i];

    if (inputValue !== undefined) {
      inputParameters[input.id] = inputValue;
    }
  }

  // Compute the tooltip for this run, keeping in mind that some simulation inputs may not be visible.
  // Note: our tooltip is a rich hint (see common/hint.ts), so we escape the name and value of our simulation inputs,
  //       which come from our UI JSON (i.e. from our file) and are shown as plain text elsewhere (see InputWidget.vue).

  const tooltipRows: string[] = [];

  for (let i = 0; i < actualUiJson.value.input.length; ++i) {
    if (!showInput.value[i]) {
      continue;
    }

    const input = actualUiJson.value.input[i];

    if (!input) {
      continue;
    }

    let inputValue: string | number | undefined = inputParameters[input.id];

    if (locApi.isDiscreteInput(input)) {
      const selectedValue = input.possibleValues.find((possibleValue) => {
        return possibleValue.value === inputParameters[input.id];
      });

      if (selectedValue?.name) {
        inputValue = selectedValue.name.charAt(0).toLowerCase() + selectedValue.name.slice(1);
      } else {
        inputValue = inputParameters[input.id];
      }
    }

    tooltipRows.push(
      `<tr><th>${common.escapeHtml(input.name)}:</th><td>${common.escapeHtml(typeof inputValue === 'number' ? common.formatNumber(inputValue) : (inputValue ?? ''))}</td></tr>`
    );
  }

  const tooltip = `<table>
  <tbody>
    ${tooltipRows.join('')}
  </tbody>
</table>`;

  // Determine the colour (of the first trace) by using the next unused colour in the palette unless all the colours
  // have already been used.

  const usedColors = new Set<string>();

  for (const run of runs.value) {
    usedColors.add(run.color);
  }

  const lastColor = runs.value[runs.value.length - 1]?.color ?? colors.DEFAULT_COLOR;
  const lastColorIndex = colors.PALETTE_COLORS.indexOf(lastColor);
  let color: string = colors.DEFAULT_COLOR;

  for (let i = 1; i <= colors.PALETTE_COLORS.length; ++i) {
    const newColor = colors.PALETTE_COLORS[(lastColorIndex + i) % colors.PALETTE_COLORS.length];

    if (newColor && (!usedColors.has(newColor) || usedColors.size === colors.PALETTE_COLORS.length)) {
      color = newColor;

      break;
    }
  }

  // Add the new run.

  if (runs.value.length === 1) {
    trackedRunId = 0;
  }

  ++trackedRunId;

  runs.value.push({
    id: `run_${trackedRunId}`,
    number: trackedRunId,
    inputParameters,
    isVisible: true,
    data: liveData.value,
    color,
    tooltip,
    isLiveRun: false
  });
};

// The name of the given run (e.g., "live run" or "run #3"), which is used in the labels of the buttons of a run, so
// that they say which run they are for (e.g., when read by a screen reader), and, capitalised, as the name of the run
// itself.

const runName = (run: SimulationRun, capitalised = false): string => {
  const res = run.isLiveRun ? 'live run' : `run #${run.number}`;

  return capitalised ? res.charAt(0).toUpperCase() + res.slice(1) : res;
};

// Keep the keyboard focus within our runs when one (or all) of them gets removed while the keyboard focus is on its (or
// their) remove button (or on another of its (or their) buttons) or on our Remove all tracked runs button since the
// focused button would otherwise disappear (or get disabled) and the keyboard focus would be lost. The keyboard focus
// goes to the remove button of the run that takes the place of the removed run or, if there is none, of the previous
// run, or to our Track run button if there are no tracked runs anymore (or to the visibility button of our live run if
// our Track run button is disabled, e.g., if our simulation has issues).
// Note: a toolbar button doesn't get the focus when it is clicked (see ToolbarButtonWidget.vue), so a button only has
//       the focus if it was focused using the keyboard (be it then activated using the keyboard or the mouse).

const runsListRef = vue.useTemplateRef<HTMLElement>('runsListRef');
const trackRunButtonRef = vue.useTemplateRef<{ $el: HTMLElement }>('trackRunButtonRef');

// Whether the keyboard focus is on one of the buttons of the runs from the given index onwards (up to the given number
// of runs).

const runsHaveFocus = (index: number, count = Infinity): boolean => {
  const activeElement = window.document.activeElement;

  return Array.from(runsListRef.value?.children ?? [])
    .slice(index, index + count)
    .some((runRow: Element) => runRow.contains(activeElement));
};

const keepFocusAfterRunRemoval = async (index: number): Promise<void> => {
  await vue.nextTick();

  // Note: the live run has no remove button, so the remove button of the run at the given index is at index - 1.

  const removeButtons = Array.from(runsListRef.value?.querySelectorAll<HTMLElement>('.run-remove-button') ?? []);
  const removeButton = removeButtons[Math.min(index, removeButtons.length) - 1];

  if (removeButton) {
    removeButton.focus();

    return;
  }

  const trackRunButton = trackRunButtonRef.value?.$el;

  if (trackRunButton instanceof HTMLButtonElement && !trackRunButton.disabled) {
    trackRunButton.focus();
  } else {
    runsListRef.value?.querySelector<HTMLElement>('.run-visibility-button')?.focus();
  }
};

const onRemoveRun = (index: number): void => {
  // Remove the given run.

  const hadFocus = runsHaveFocus(index, 1);

  runs.value.splice(index, 1);

  if (hadFocus) {
    void keepFocusAfterRunRemoval(index);
  }
};

const onRemoveAllRuns = (event?: Event): void => {
  // Remove all the runs except the live run.
  // Note: we may also be called programmatically (e.g., when our settings get updated), in which case there is no
  //       event.

  const hadFocus = !!event && (event.currentTarget === window.document.activeElement || runsHaveFocus(1));

  runs.value.splice(1);

  if (hadFocus) {
    void keepFocusAfterRunRemoval(1);
  }
};

const onToggleRun = (index: number): void => {
  // Toggle the visibility of the given run.

  const run = runs.value[index];

  if (run) {
    run.isVisible = !run.isVisible;
  }
};

const onRunColorChange = (index: number, color: string): void => {
  const run = runs.value[index];

  if (run) {
    run.color = color;
  }
};

// Show/hide our colour popover for the given run.
// Note #1: when our popover is shown using the keyboard, the swatch of the current colour of our run is focused (see
//          its autofocus attribute), so that our popover can be used with the keyboard straightaway. When it is shown
//          using the mouse, our swatches are focused (and therefore get a focus ring and show their hint) only once the
//          keyboard is used, so it is our swatches' container that is focused (see its autofocus attribute) and the
//          swatch of the current colour of our run gets focused as soon as Tab or an arrow key is pressed (or the
//          first/last swatch if Home/End is pressed, see onColorSwatchesKeyDown()). Otherwise, the swatch of the
//          current colour of our run would be focused programmatically, in which case the browser decides whether it
//          gets a focus ring (and therefore shows its hint) based on how the keyboard focus was last moved (e.g., not
//          once a swatch has been clicked).
// Note #2: a click event that is triggered using the keyboard (i.e. using Enter or Space) has no detail.
// Note #3: our popover keeps the keyboard focus within itself (i.e. Tab goes from one swatch to another), and Escape
//          hides it and gives the keyboard focus back to the colour button of our run.
// Note #4: the left/right arrow keys also go from one swatch to another (wrapping around), and the Home/End keys go to
//          the first/last swatch (see onColorSwatchesKeyDown()).
// Note #5: our popover is toggled when the colour button of the run for which it is shown is pressed, but it is moved
//          to another run when the colour button of that run is pressed, i.e. it is hidden and then shown again for
//          that run (so that it gets aligned with, and focused for, that run). Our run is only updated once our popover
//          has started hiding, so that it doesn't show the colour of the other run while hiding. Also, our popover is
//          shown again for the colour button that was pressed, which we must therefore pass on explicitly since the
//          current target of the event cannot be relied upon by then (e.g., it is null once the event has been
//          dispatched, as is the case for a click that is triggered programmatically).

const onToggleRunColorPopover = async (index: number, event: MouseEvent): Promise<void> => {
  const popover = runColorPopoverRef.value;
  const colorButton = event.currentTarget;
  const openedUsingKeyboard = event.detail === 0;

  if (!popover || !(colorButton instanceof HTMLElement)) {
    return;
  }

  if (runColorPopoverVisible.value && runColorPopoverIndex.value !== index) {
    popover.hide();

    await vue.nextTick();

    runColorPopoverIndex.value = index;
    runColorPopoverOpenedUsingKeyboard.value = openedUsingKeyboard;

    popover.show({ currentTarget: colorButton } as unknown as Event, colorButton);

    return;
  }

  runColorPopoverIndex.value = index;
  runColorPopoverOpenedUsingKeyboard.value = openedUsingKeyboard;

  popover.toggle(event);
};

const onColorSwatchesKeyDown = (event: KeyboardEvent): void => {
  if (!['Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    return;
  }

  const swatches = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.color-swatch'));
  const index = swatches.indexOf(window.document.activeElement as HTMLElement);

  // Focus the swatch of the current colour of our run (or the first/last swatch) if no swatch has the focus yet, i.e.
  // if our popover was shown using the mouse (see Note #1 above).

  if (index === -1) {
    event.preventDefault();

    const selectedIndex = swatches.findIndex((swatch: HTMLElement) =>
      swatch.classList.contains('color-swatch-selected')
    );

    swatches[
      event.key === 'Home' ? 0 : event.key === 'End' ? swatches.length - 1 : Math.max(selectedIndex, 0)
    ]?.focus();

    return;
  }

  // Let our popover handle Tab (see Note #3 above).

  if (event.key === 'Tab') {
    return;
  }

  event.preventDefault();

  const newIndex =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? swatches.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + swatches.length) % swatches.length;

  swatches[newIndex]?.focus();
};

// Return the given SED-ML, but with its model referring to the model file in our OMEX file.
// Note #1: libOpenCOR uses the file name or URL of our model as its source, e.g., "file:///some/path/model.cellml" for
//          a local file (and with some characters percent-encoded), so we cannot simply replace the file name of our
//          model with the name of the model file in our OMEX file (we would, for instance, get "file://model.cellml",
//          which is an absolute URL rather than a reference to a file in our OMEX file).
// Note #2: a model which source starts with "#" is derived from another model in the SED-ML, so we leave its source as
//          is.

const archiveSedml = (sedml: string): string => {
  const sedmlDocument = new DOMParser().parseFromString(sedml, 'application/xml');

  if (sedmlDocument.getElementsByTagName('parsererror').length) {
    throw new Error('The SED-ML could not be parsed.');
  }

  for (const sedmlModel of Array.from(sedmlDocument.getElementsByTagNameNS('*', 'model'))) {
    if (!sedmlModel.getAttribute('source')?.startsWith('#')) {
      sedmlModel.setAttribute('source', 'model.cellml');
    }
  }

  // Note: XMLSerializer may or may not include an XML declaration (and, if it does, it doesn't follow it with a new
  //       line) and it doesn't end its output with a new line, unlike libOpenCOR, so we use our own XML declaration and
  //       new lines.

  const root = new XMLSerializer()
    .serializeToString(sedmlDocument)
    .replace(/^<\?xml[^>]*\?>\s*/, '')
    .trimEnd();

  return `<?xml version="1.0" encoding="UTF-8"?>\n${root}\n`;
};

// Download OMEX file.
// Note: creating our OMEX file may fail (e.g., if libOpenCOR throws an exception while retrieving the contents of our
//       model file or serialising our document, or if our OMEX file cannot be generated), in which case we let people
//       know about it (as in the CellDL Editor view) rather than silently not download anything.

const reportOmexFileExportIssue = (issue: unknown): void => {
  addToast({
    severity: 'error',
    summary: 'Cannot Export OMEX File',
    detail: toastIssueDetail(props.file.canonicalPath(), common.formatMessage(common.formatError(issue)))
  });
};

const onDownloadOmexFile = async (): Promise<void> => {
  let modelFile: locApi.File | null | undefined;

  try {
    modelFile = model?.file();
  } catch (error: unknown) {
    reportOmexFileExportIssue(error);

    return;
  }

  if (!modelFile) {
    reportOmexFileExportIssue('No model file is available.');

    return;
  }

  try {
    const jsZip = new dependencies._jsZip();
    const baseFileName = common.baseFileName(common.fileName(props.file.canonicalPath()));

    jsZip.file(
      'manifest.xml',
      `<?xml version='1.0' encoding='UTF-8' standalone='yes'?>
<omexManifest xmlns="http://identifiers.org/combine.specifications/omex-manifest">
  <content location="." format="http://identifiers.org/combine.specifications/omex"/>
  <content location="document.sedml" format="http://identifiers.org/combine.specifications/sed-ml" master="true"/>
  <content location="model.cellml" format="http://identifiers.org/combine.specifications/cellml"/>
  <content location="simulation.json" format="http://purl.org/NET/mediatypes/application/json"/>
</omexManifest>
`
    );

    // Note: we release our model file even if something goes wrong while retrieving its contents or serialising our
    //       document.

    try {
      jsZip.file('model.cellml', modelFile.contents());
      jsZip.file('document.sedml', archiveSedml(document.serialise()));
    } finally {
      modelFile.release();
    }

    jsZip.file('simulation.json', JSON.stringify(actualUiJson.value, locApi.uiJsonReplacer, 2));

    common.downloadFile(
      `${baseFileName}.omex`,
      await jsZip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE'
      }),
      'application/zip'
    );
  } catch (error: unknown) {
    reportOmexFileExportIssue(error);
  }
};

// Settings dialog event handler.

const onSettingsOk = (updatedSettings: SimulationExperimentInteractiveViewSettings): void => {
  if (!uniformTimeCourse) {
    settingsVisible.value = false;

    return;
  }

  const newSettingsJson = serialisedSettings(updatedSettings);
  const settingsHaveChanges = newSettingsJson !== oldSettings.value;

  oldSettings.value = newSettingsJson;

  if (!settingsHaveChanges) {
    settingsVisible.value = false;

    return;
  }

  // Cancel any simulation run that is in progress since its results would be stale (and would otherwise be reported
  // using our new settings).

  cancelSimulation();

  // Clear all our tracked runs.

  onRemoveAllRuns();

  // Update our settings and hide the dialog.
  // Note: our settings may have been confirmed even though they have some issues (so that they can, for instance, be
  //       saved as an OMEX file and fixed later), in which case we must not silently run our simulation with some other
  //       settings, but let libOpenCOR report those issues. So, our number of steps is such that our point interval can
  //       be retrieved from it (e.g., a negative point interval gives a negative number of steps), unless our point
  //       interval is zero, not finite, or so small that our number of steps cannot be handled by libOpenCOR, in which
  //       case we use zero steps. Either way, libOpenCOR will report an invalid number of steps. If our settings are
  //       valid, then we use at least one step (i.e. if our point interval is greater than our simulation range).

  const { initialPoint, startingPoint, endingPoint, pointInterval } = updatedSettings.simulation;

  uniformTimeCourse.setInitialTime(initialPoint);
  uniformTimeCourse.setOutputStartTime(startingPoint);
  uniformTimeCourse.setOutputEndTime(endingPoint);

  let numberOfSteps = Math.round((endingPoint - startingPoint) / pointInterval);

  if (Number.isFinite(pointInterval) && pointInterval > 0 && endingPoint > startingPoint) {
    numberOfSteps = Math.max(1, numberOfSteps);
  }

  if (!Number.isFinite(numberOfSteps) || Math.abs(numberOfSteps) > locApi.MAXIMUM_NUMBER_OF_STEPS) {
    numberOfSteps = 0;
  }

  uniformTimeCourse.setNumberOfSteps(numberOfSteps);

  cvode?.setMaximumStep(updatedSettings.solvers.cvodeMaximumStep);

  actualUiJson.value = locApi.cleanUiJson(updatedSettings.interactive.uiJson);
  uiJsonStructureRepaired.value = false;
  settingsVisible.value = false;

  // Validate the new UI JSON settings.

  uiJsonIssues.value = locApi.validateUiJson(updatedSettings.interactive.uiJson, {
    allModelParameters: allModelParameters.value,
    editableModelParameters: editableModelParameters.value
  });

  // Make sure that our next simulation run doesn't use our current instance since it was instantiated using our old
  // settings.
  // Note: this is only relevant if our current instance has yet to be run (e.g., if our previous simulation run
  //       couldn't be started because of some issues).

  instanceIsPristine = false;

  // Remove the model changes from our previous simulation run if our new UI JSON is invalid.
  // Note: we don't run any simulation with an invalid UI JSON, so those model changes would otherwise be left in our
  //       document and, therefore, be exported with it (see onDownloadOmexFile()) even though they don't match our new
  //       UI JSON.

  if (uiJsonIssues.value.length > 0) {
    applyModelChanges([]);

    return;
  }

  // Update our UI.

  updateUi();

  // Update the simulation with the new UI JSON settings.

  updateSimulation();
};

// Update the simulation following a change to one of our inputs.
// Note: an input (e.g., a slider being dragged) can change faster than a simulation run completes. So, rather than
//       starting a new simulation run (and therefore instantiating a new instance) for every change, we let the current
//       simulation run complete and then start a new one using the latest input values (i.e. latest value wins). This
//       means that intermediate input values may be skipped, but that we always have at most one simulation run in
//       flight and that the simulation is still updated while an input is being changed.

let inputSimulationUpdateInFlight: Promise<void> | null = null;
let inputSimulationUpdatePending = false;

const startInputSimulationUpdate = (): void => {
  const inputSimulationUpdate = updateSimulation().finally(async () => {
    // Give our plots a chance to be rendered before starting a new simulation run, if needed.

    if (inputSimulationUpdatePending) {
      await common.waitForNextAnimationFrame();
    }

    // Check whether we have been superseded by a newer input simulation update (see onInputChangeEnd()), in which case
    // it is up to that update to deal with any pending input change.

    if (inputSimulationUpdate !== inputSimulationUpdateInFlight) {
      return;
    }

    inputSimulationUpdateInFlight = null;

    if (inputSimulationUpdatePending) {
      inputSimulationUpdatePending = false;

      startInputSimulationUpdate();
    }
  });

  inputSimulationUpdateInFlight = inputSimulationUpdate;
};

const onInputChange = (): void => {
  if (inputSimulationUpdateInFlight) {
    inputSimulationUpdatePending = true;

    return;
  }

  startInputSimulationUpdate();
};

const onInputChangeEnd = (): void => {
  // An input has finished changing (e.g., a value has been selected or a slider has been released), so rather than wait
  // for the current simulation run to complete, cancel it and start a new one straight away using the final input
  // values, if needed.
  // Note: updateSimulation() takes care of stopping the current simulation run.

  if (inputSimulationUpdatePending) {
    inputSimulationUpdatePending = false;

    startInputSimulationUpdate();
  }
};

// Reset all our simulation inputs to their default values.
// Note: a scalar input may show a value that has yet to be committed (i.e. while it is being edited), so we also keep
//       track of whether the value shown by an input is its default value, so that our inputs can be reset even if
//       their committed values are their default values. An input that doesn't tell us whether the value it shows is
//       its default value (e.g., a discrete input) shows its committed value.

const onInputAtDefaultValueChange = (index: number, atDefaultValue: boolean): void => {
  inputsShownAtDefaultValues.value[index] = atDefaultValue;
};

const allSimulationInputsAtDefaultValues = vue.computed<boolean>(() => {
  return actualUiJson.value.input.every((input: locApi.UiJsonInput, index: number) => {
    return inputValues.value[index] === input.defaultValue && inputsShownAtDefaultValues.value[index] !== false;
  });
});

// Give the keyboard focus to our first visible simulation input, if our Reset all simulation inputs button had it,
// since that button gets hidden (and disabled) once all our simulation inputs are at their default values, and the
// keyboard focus would otherwise be lost (as when removing runs, see keepFocusAfterRunRemoval()).
// Note #1: our reset button keeps the focus where it is when clicked (see its keepFocus property), so it only has the
//          focus if it was focused using the keyboard.
// Note #2: we look for the first element that can be tabbed to, i.e. the text field of a scalar input or the select of
//          a discrete input, since it comes before the other elements of an input that can be tabbed to (e.g., the
//          handle of the slider of a scalar input). We do this using the DOM since the order of our input widgets in
//          inputWidgetsRef is not guaranteed to be the order in which they are shown.

const simulationInputsRef = vue.useTemplateRef<HTMLElement>('simulationInputsRef');
const TABBABLE_ELEMENTS = 'input:not([type="hidden"], [tabindex="-1"]), [tabindex]:not([tabindex="-1"])';

const keepFocusAfterInputsReset = async (resetButton: Element): Promise<void> => {
  await vue.nextTick();

  // Don't move the keyboard focus if it has gone somewhere else in the meantime (i.e. somewhere else than <body> or our
  // reset button, which may keep the keyboard focus once disabled, depending on the browser).

  const activeElement = window.document.activeElement;

  if (activeElement && activeElement !== window.document.body && activeElement !== resetButton) {
    return;
  }

  Array.from(simulationInputsRef.value?.querySelectorAll<HTMLElement>(TABBABLE_ELEMENTS) ?? [])
    .find((element: HTMLElement) => element.getClientRects().length > 0 && !element.matches(':disabled'))
    ?.focus();
};

const onResetInputs = (event: Event): void => {
  const resetButton = event.currentTarget instanceof Element ? event.currentTarget : null;
  const hadFocus = !!resetButton && resetButton === window.document.activeElement;

  // Discard any value that is being edited, so that it doesn't get committed (and simulated) once its input loses the
  // focus.
  // Note: our reset button keeps the focus where it is when clicked (see its keepFocus property), so that the input
  //       that has the focus (if any) doesn't commit its value before we get here.

  for (const inputWidget of inputWidgetsRef.value) {
    inputWidget.discardEdit();
  }

  // Reset our input values and rerun our simulation, but only if needed (i.e. if there was only a value being edited
  // then there is nothing else to do).

  const defaultInputValues = actualUiJson.value.input.map((input: locApi.UiJsonInput) => {
    return input.defaultValue;
  });

  if (
    !defaultInputValues.every((defaultInputValue: number, index: number) => {
      return inputValues.value[index] === defaultInputValue;
    })
  ) {
    inputValues.value = defaultInputValues;

    onInputChange();
    onInputChangeEnd();
  }

  // Keep the keyboard focus, if our reset button had it.
  // Note: we do this once our inputs have been reset, so that we wait for our UI to reflect it (e.g., for our reset
  //       button to be hidden and for some of our inputs to be shown/hidden, see runSimulation()). Otherwise, we would
  //       look for our first visible simulation input before our UI gets updated, i.e. we might give the keyboard focus
  //       to an input that is about to be hidden.

  if (hadFocus) {
    void keepFocusAfterInputsReset(resetButton);
  }
};

// Make sure that any pending simulation updates are discarded once we get unmounted.

vue.onBeforeUnmount(() => {
  ++simulationGeneration;

  clearTimeout(slowSimulationTimer);
  clearTimeout(runStatusTimer);
  clearTimeout(progressResetTimer);

  inputSimulationUpdatePending = false;

  // Dispose of our instance and release our document (and its model and simulation).
  // Note: we always release our document, even if something goes wrong with our instance (e.g., if libOpenCOR throws an
  //       exception while stopping a simulation run) since we would otherwise leak it.

  try {
    if (instance) {
      disposeInstance(instance);
    }
  } catch (error: unknown) {
    console.error('OpenCOR: an error occurred while disposing of a simulation instance:', common.formatError(error));
  } finally {
    instance = null;
    instanceTask = null;

    document.release();
  }
});

// Various things that need to be done once we are mounted.

vue.onMounted(() => {
  opencorElement.value = rootRef.value?.closest<HTMLElement>('.opencor') ?? null;
  fileTabElement.value = rootRef.value?.offsetParent instanceof HTMLElement ? rootRef.value.offsetParent : null;

  updateSimulation();

  const windowIsFocused = vueusecore.useWindowFocus();

  vue.watch(
    () => windowIsFocused.value,
    (isFocused) => {
      if (!isFocused) {
        if (runColorPopoverIndex.value !== -1) {
          runColorPopoverRef.value?.hide();

          runColorPopoverIndex.value = -1;
        }
      }
    }
  );
});
</script>

<style scoped>
/**
 * Stop button, in simulation-only mode (see our template).
 */

.floating-stop-button {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  z-index: 1;
  border-radius: var(--p-border-radius-md);
  background-color: var(--p-content-background);
  box-shadow: var(--opencor-overlay-shadow);
}

/**
 * A colour swatch, whose background colour is set inline (using the colour it stands for). A colour swatch is a plain
 * <button>, so we cannot rely on a global button reset (e.g., when OpenCOR is embedded in a host app without one),
 * hence we explicitly set its padding and border.
 */

.color-swatch {
  padding: 0;
  border: none;
}

.color-swatch:hover {
  box-shadow: 0 2px 8px var(--p-shadow-color, rgba(0, 0, 0, 0.15));
}

.opencor-dark-mode .color-swatch:hover {
  box-shadow: 0 2px 8px var(--p-shadow-color-dark, rgba(255, 255, 255, 0.15));
}

/**
 * Selected swatch, which has a ring in our text colour around it.
 * Note: our ring is a box shadow (rather than an outline), so that our focus ring, which is an outline that is offset
 *       by the width of our ring (see app.css), is drawn right outside it. So, our ring must also be combined with the
 *       box shadow of a hovered swatch (in both light and dark modes).
 */

.color-swatch-selected {
  box-shadow: 0 0 0 var(--opencor-focus-ring-width) var(--p-text-color);
}

.color-swatch-selected:hover {
  box-shadow:
    0 0 0 var(--opencor-focus-ring-width) var(--p-text-color),
    0 2px 8px var(--p-shadow-color, rgba(0, 0, 0, 0.15));
}

.opencor-dark-mode .color-swatch-selected:hover {
  box-shadow:
    0 0 0 var(--opencor-focus-ring-width) var(--p-text-color),
    0 2px 8px var(--p-shadow-color-dark, rgba(255, 255, 255, 0.15));
}

/**
 * Empty view, i.e. when our view has not been configured yet.
 */

.empty-view {
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 1rem;
  text-align: center;
}

.empty-view-icon {
  margin-bottom: 0.25rem;
  color: var(--p-text-muted-color);
  font-size: 1.5rem;
}

.empty-view-title {
  margin: 0;
  color: var(--p-text-color);
  font-weight: 600;
}

.empty-view-text {
  margin: 0 0 0.5rem;
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
}

/**
 * Runs, which actions are always shown (so that they can easily be discovered), but with small icons (the same size as
 * that of our colour button), so that they don't stand out.
 */

.runs-list {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.run-row {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.125rem 0.25rem 0.125rem 0.125rem;
  border-radius: 0.375rem;
  transition: background-color 0.15s ease;
}

.run-row:hover {
  background-color: var(--p-content-hover-background);
}

.run-name {
  overflow: hidden;
  font-size: 0.875rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/**
 * Note: we only fade the icon of the colour button of a hidden run since fading the button itself would also fade its
 *       tooltip (see ToolbarButtonWidget.vue).
 */

.run-row-hidden .run-name,
.run-row-hidden .run-color-button :deep(.toolbar-button-icon) {
  opacity: 0.45;
}

.run-color-button :deep(.toolbar-button-icon),
.run-actions :deep(.toolbar-button-icon) {
  font-size: 0.75rem;
}

.run-actions {
  display: flex;
  align-items: center;
}

.empty-state {
  padding: 0.5rem;
  border: 1px dashed var(--p-content-border-color);
  border-radius: 0.5rem;
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
  text-align: center;
}
</style>
