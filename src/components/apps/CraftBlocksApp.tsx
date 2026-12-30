import { useCallback, useEffect, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import {
  Archive,
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  Flag,
  FolderPlus,
  LayoutGrid,
  Link2,
  Pencil,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { craftBlockRuntime, type CompiledBlockProgram } from '../../lib/blockRuntime';
import {
  ASSET_DRAG_MIME,
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
} from '../../lib/projectAssets';
import type { AssetDraft } from '../../lib/libraryImport';
import {
  DEFAULT_SCENE_ID,
  MAX_PROJECT_SCENES,
  createDefaultScene,
  type ProjectScene,
} from '../../lib/projectProperties';
import {
  BLOCKLY_WORKSPACE_MAX_BYTES,
  GLOBAL_SCENE_ID,
} from '../../lib/tilemapCodec';
import {
  MAX_SCRIPT_MODULES,
  buildEmptyScriptModuleWorkspace,
  findImportedScriptModuleKeys,
  isScriptModuleKey,
  listScriptModules,
  makeScriptModuleKey,
} from '../../lib/scriptModules';
import { soundEngine } from '../../lib/soundEngine';
import type { CraftTheme, LibraryAsset, ProjectAsset, StageConfig } from '../../types/craft';
import {
  CRAFT_TOOLBOX,
  buildEmptyStarterWorkspace,
  compileHeadlessMultiSceneProgram,
  compileMultiSceneProgram,
  disposeCompiledProgramWorkspaces,
  ensureCraftBlocksRegistered,
  generateReadableBlockCode,
  getCraftBlocklyTheme,
  setBlocklyAssetCatalog,
  setBlocklySceneCatalog,
  setBlocklyScriptCatalog,
} from './blocks/craftBlockly';
import { buildBlockSearchFlyout } from './blocks/craftBlockSearch';
import {
  mergeBlockIntoWorkspaceSnapshot,
  serializeBlockStackForTransfer,
  type SerializedBlockTransferPayload,
} from './blocks/blockTransfer';
import {
  appendBlockSnippetToWorkspace,
  formatBlockSnippetText,
  parseBlockSnippet,
  serializeBlockToSnippet,
  serializeWorkspaceToSnippet,
  type PulsarBlockSnippetPayload,
} from './blocks/blockSnippetCodec';
import {
  searchBlocksAcrossTabs,
  type ProjectBlockSearchHit,
} from './blocks/projectBlockSearch';
import { AddScriptModulePopover } from './blocks/AddScriptModulePopover';
import {
  BlockTransferModal,
  type BlockTransferTarget,
} from './blocks/BlockTransferModal';
import { ProjectBlockSearchModal } from './blocks/ProjectBlockSearchModal';

const BLOCK_COPY_MENU_ID = 'craft_copy_block_to_tab';
const BLOCK_MOVE_MENU_ID = 'craft_move_block_to_tab';
const BLOCK_COPY_SNIPPET_MENU_ID = 'craft_copy_block_snippet';

const BLOCKLY_STORAGE_PREFIX = 'pulsar_blockly_v2_';
const ASSET_BLOCKLY_PREFIX = 'pulsar_blockly_asset_v2_';
const FIXED_FLYOUT_SCALE = 0.84;

function getSceneStorageKey(cartridgeId: string, sceneId: string): string {
  return `${BLOCKLY_STORAGE_PREFIX}${cartridgeId}__${sceneId}`;
}

function readSceneSnapshotFromStorage(
  cartridgeId: string,
  sceneId: string,
  isPrimaryScene: boolean,
  cloudFallback?: Record<string, string>
): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(getSceneStorageKey(cartridgeId, sceneId));
    if (raw) return JSON.parse(raw) as Record<string, unknown>;
    if (cloudFallback && typeof cloudFallback[sceneId] === 'string' && cloudFallback[sceneId]) {
      const parsed = JSON.parse(cloudFallback[sceneId]) as Record<string, unknown>;
      window.localStorage.setItem(getSceneStorageKey(cartridgeId, sceneId), cloudFallback[sceneId]);
      return parsed;
    }
    // Seamless migration for pre-multi-scene workspaces stored under the legacy key
    if (isPrimaryScene || sceneId === DEFAULT_SCENE_ID) {
      const legacy = window.localStorage.getItem(`${BLOCKLY_STORAGE_PREFIX}${cartridgeId}`);
      if (legacy) return JSON.parse(legacy) as Record<string, unknown>;
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

function writeSceneSnapshotToStorage(
  cartridgeId: string,
  sceneId: string,
  snapshot: Record<string, unknown>
): void {
  try {
    window.localStorage.setItem(getSceneStorageKey(cartridgeId, sceneId), JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

function buildSceneStarterWorkspace(isFirstScene: boolean): Record<string, unknown> {
  if (isFirstScene) return buildEmptyStarterWorkspace();
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'craft_event_scene_enter',
          x: 36,
          y: 28,
        },
      ],
    },
  };
}

/**
 * Keeps the left Blockly category flyout at a constant, easily readable scale
 * so mouse-wheel zooming only scales the code canvas itself.
 */
class CraftFixedScaleFlyout extends Blockly.VerticalFlyout {
  override init(targetWorkspace: Blockly.WorkspaceSvg): void {
    super.init(targetWorkspace);
    this.workspace_.scale = FIXED_FLYOUT_SCALE;
  }

  override getFlyoutScale(): number {
    return FIXED_FLYOUT_SCALE;
  }

  protected override layout_(contents: Blockly.FlyoutItem[]): void {
    super.layout_(contents);
    this.workspace_.scale = FIXED_FLYOUT_SCALE;
  }

  protected override reflowInternal_(): void {
    this.workspace_.scale = FIXED_FLYOUT_SCALE;
    super.reflowInternal_();
    if (this.isVisible()) {
      const metrics = this.workspace_.getMetricsManager().getAbsoluteMetrics();
      this.workspace_.translate(
        this.workspace_.scrollX + metrics.left,
        this.workspace_.scrollY + metrics.top
      );
    }
  }
}

interface CraftBlocksAppProps {
  cartridgeId: string;
  theme?: CraftTheme;
  assets: ProjectAsset[];
  scenes: ProjectScene[];
  activeSceneId: string;
  startSceneId: string;
  stageConfig: StageConfig;
  blocklyWorkspaces?: Record<string, string>;
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  snippetInsertRequest?: { snippet: PulsarBlockSnippetPayload; nonce: number } | null;
  onChangeStageConfig: (patch: Partial<StageConfig>) => void;
  onUpdateBlocklyWorkspaces?: (workspaces: Record<string, string>) => void;
  onSelectScene: (sceneId: string) => void;
  onUpdateScenes: (patch: {
    scenes?: ProjectScene[];
    activeSceneId?: string;
    startSceneId?: string;
  }) => void;
  onDuplicateSceneTilemap?: (sourceSceneId: string, newSceneId: string) => void;
  onOpenStage: () => void;
  onSaveToAssets?: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => ProjectAsset | null;
  onSaveToLibraryFolder?: (draft: AssetDraft) => void;
  onSaveToExplorerLibrary?: (
    draft: AssetDraft,
    options?: { folderId?: string; forceCopy?: boolean }
  ) => LibraryAsset | null;
  onNotify?: (msg: string) => void;
}

interface VariablePromptState {
  message: string;
  defaultValue: string;
  callback: (result: string | null) => void;
}

export function CraftBlocksApp({
  cartridgeId,
  theme = 'dark-neumorph',
  assets,
  scenes,
  activeSceneId,
  startSceneId,
  stageConfig,
  blocklyWorkspaces,
  assetRequest,
  snippetInsertRequest,
  onUpdateBlocklyWorkspaces,
  onSelectScene,
  onUpdateScenes,
  onDuplicateSceneTilemap,
  onOpenStage,
  onSaveToAssets,
  onSaveToLibraryFolder,
  onSaveToExplorerLibrary,
  onNotify,
}: CraftBlocksAppProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const themeRef = useRef<CraftTheme>(theme);
  themeRef.current = theme;
  const stageConfigRef = useRef(stageConfig);
  stageConfigRef.current = stageConfig;
  const assetsRef = useRef(assets);
  assetsRef.current = assets;
  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;
  const activeSceneIdRef = useRef(activeSceneId);
  activeSceneIdRef.current = activeSceneId;
  const cloudWorkspacesRef = useRef<Record<string, string> | undefined>(blocklyWorkspaces);
  cloudWorkspacesRef.current = blocklyWorkspaces;
  const onUpdateCloudWorkspacesRef = useRef(onUpdateBlocklyWorkspaces);
  onUpdateCloudWorkspacesRef.current = onUpdateBlocklyWorkspaces;
  const loadedSceneIdRef = useRef<string | null>(null);
  const suppressSyncRef = useRef<boolean>(false);
  const hasEditedSceneRef = useRef<boolean>(false);
  const lastAssetNonceRef = useRef<number>(0);
  const lastSnippetNonceRef = useRef<number>(0);
  const cloudPushTimerRef = useRef<number | null>(null);
  const lastCompiledProgramRef = useRef<CompiledBlockProgram | null>(null);
  const lastEmittedWorkspacesRef = useRef<string>('');
  const prevWorkspacesPropRef = useRef<string>('');

  // Sync live catalogs immediately so dynamic dropdowns always reflect real project assets & scenes
  setBlocklyAssetCatalog(assets);
  setBlocklySceneCatalog(scenes);

  const [generatedCode, setGeneratedCode] = useState<string>('');
  const [blockCount, setBlockCount] = useState<number>(0);
  const [showCodePanel, setShowCodePanel] = useState<boolean>(false);
  const [editingAssetId, setEditingAssetId] = useState<string | undefined>(undefined);
  const [editingAssetName, setEditingAssetName] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);
  const [varPrompt, setVarPrompt] = useState<VariablePromptState | null>(null);
  const [varPromptInput, setVarPromptInput] = useState<string>('');
  const [dragAssetActive, setDragAssetActive] = useState<boolean>(false);
  const [renamingSceneId, setRenamingSceneId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [blockSearchQuery, setBlockSearchQuery] = useState<string>('');
  const [editingGlobal, setEditingGlobal] = useState<boolean>(false);
  const editingGlobalRef = useRef<boolean>(false);
  editingGlobalRef.current = editingGlobal;
  const [activeModuleKey, setActiveModuleKey] = useState<string | null>(null);
  const activeModuleKeyRef = useRef<string | null>(null);
  activeModuleKeyRef.current = activeModuleKey;
  const [extraModuleKeys, setExtraModuleKeys] = useState<string[]>([]);
  const extraModuleKeysRef = useRef<string[]>([]);
  extraModuleKeysRef.current = extraModuleKeys;
  const [showAddScriptMenu, setShowAddScriptMenu] = useState<boolean>(false);
  const [newScriptName, setNewScriptName] = useState<string>('');
  const [blockTransfer, setBlockTransfer] = useState<{
    block: Blockly.Block;
    payload: SerializedBlockTransferPayload;
    mode: 'copy' | 'move';
  } | null>(null);
  const [switchAfterTransfer, setSwitchAfterTransfer] = useState<boolean>(false);
  const [showProjectSearch, setShowProjectSearch] = useState<boolean>(false);
  const [projectSearchQuery, setProjectSearchQuery] = useState<string>('');
  const pendingFocusBlockIdRef = useRef<string | null>(null);
  const [pasteModalOpen, setPasteModalOpen] = useState<boolean>(false);
  const [pasteModalText, setPasteModalText] = useState<string>('');
  const [pasteModalError, setPasteModalError] = useState<string | null>(null);
  const copyBlockSnippetRef = useRef<((block: Blockly.Block) => void) | null>(null);
  const openBlockTransferRef = useRef<
    ((block: Blockly.Block, mode: 'copy' | 'move') => void) | null
  >(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const applyingSearchRef = useRef<boolean>(false);
  const searchOpenedFlyoutRef = useRef<boolean>(false);

  const scriptModules = listScriptModules(blocklyWorkspaces, extraModuleKeys);
  const importedModuleKeys = findImportedScriptModuleKeys(blocklyWorkspaces);
  const scriptModuleKeysRef = useRef<string[]>(scriptModules.map((m) => m.key));
  scriptModuleKeysRef.current = scriptModules.map((m) => m.key);
  const scriptModulesSignature = scriptModules.map((m) => `${m.key}:${m.label}`).join('|');
  setBlocklyScriptCatalog(scriptModules);

  const getCurrentTabKey = useCallback(
    () =>
      activeModuleKeyRef.current ||
      (editingGlobalRef.current ? GLOBAL_SCENE_ID : activeSceneIdRef.current) ||
      scenesRef.current[0]?.id ||
      DEFAULT_SCENE_ID,
    []
  );

  const flushAllWorkspacesToCartridge = useCallback(
    (activeWs?: Blockly.WorkspaceSvg | null, activeSid?: string) => {
      const fn = onUpdateCloudWorkspacesRef.current;
      if (!fn) return;
      const out: Record<string, string> = {};
      const activeId = activeSid || loadedSceneIdRef.current || activeSceneIdRef.current;
      if (activeWs && activeId) {
        try {
          const snap = Blockly.serialization.workspaces.save(activeWs) as Record<string, unknown>;
          const json = JSON.stringify(snap);
          if (json.length <= BLOCKLY_WORKSPACE_MAX_BYTES) out[activeId] = json;
        } catch {
          // ignore serialization errors
        }
      }
      const allIdsToFlush = [
        GLOBAL_SCENE_ID,
        ...scriptModuleKeysRef.current,
        ...scenesRef.current.map((s) => s.id),
      ];
      for (const sid of allIdsToFlush) {
        if (out[sid]) continue;
        try {
          const raw =
            window.localStorage.getItem(getSceneStorageKey(cartridgeId, sid)) ??
            cloudWorkspacesRef.current?.[sid];
          if (raw && raw.length <= BLOCKLY_WORKSPACE_MAX_BYTES) {
            out[sid] = raw;
          }
        } catch {
          // ignore storage errors
        }
      }
      const sig = Object.entries(out)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v.length}:${v.slice(0, 24)}:${v.slice(-24)}`)
        .join('|');
      lastEmittedWorkspacesRef.current = sig;
      fn(out);
    },
    [cartridgeId]
  );

  const scheduleCloudWorkspaceFlush = useCallback(
    (ws: Blockly.WorkspaceSvg, sceneId: string) => {
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
      }
      cloudPushTimerRef.current = window.setTimeout(() => {
        cloudPushTimerRef.current = null;
        flushAllWorkspacesToCartridge(ws, sceneId);
      }, 450);
    },
    [flushAllWorkspacesToCartridge]
  );

  const syncWorkspaceToRuntime = useCallback(
    (ws: Blockly.WorkspaceSvg, sceneIdOverride?: string, pushCloud = true) => {
      const targetSceneId = sceneIdOverride || getCurrentTabKey();
      const code = generateReadableBlockCode(ws);
      setGeneratedCode(code);
      setBlockCount(ws.getAllBlocks(false).length);
      setCanUndo(ws.getUndoStack().length > 0);
      setCanRedo(ws.getRedoStack().length > 0);

      try {
        const snapshot = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
        writeSceneSnapshotToStorage(cartridgeId, targetSceneId, snapshot);
      } catch {
        // ignore storage errors
      }

      if (pushCloud) {
        scheduleCloudWorkspaceFlush(ws, targetSceneId);
      }

      const sceneList = scenesRef.current;
      const primaryId = sceneList[0]?.id ?? DEFAULT_SCENE_ID;
      const prevCompiled = lastCompiledProgramRef.current;
      const compiled = compileMultiSceneProgram(
        [...sceneList.map((s) => s.id), ...scriptModuleKeysRef.current],
        targetSceneId,
        ws,
        (sid) =>
          readSceneSnapshotFromStorage(
            cartridgeId,
            sid,
            sid === primaryId,
            cloudWorkspacesRef.current
          )
      );
      lastCompiledProgramRef.current = compiled;
      craftBlockRuntime.setProgram(compiled);
      if (prevCompiled && prevCompiled !== compiled) {
        disposeCompiledProgramWorkspaces(prevCompiled);
      }
    },
    [cartridgeId, getCurrentTabKey, scheduleCloudWorkspaceFlush]
  );

  const loadSceneIntoWorkspace = useCallback(
    (ws: Blockly.WorkspaceSvg, sceneId: string) => {
      const sceneList = scenesRef.current;
      const isPrimary = sceneList[0]?.id === sceneId || sceneId === DEFAULT_SCENE_ID;

      suppressSyncRef.current = true;
      Blockly.Events.disable();
      try {
        ws.clear();
        let loaded = false;
        const snapshot = readSceneSnapshotFromStorage(
          cartridgeId,
          sceneId,
          isPrimary,
          cloudWorkspacesRef.current
        );
        if (snapshot) {
          try {
            Blockly.serialization.workspaces.load(snapshot, ws);
            loaded = ws.getAllBlocks(false).length > 0;
          } catch {
            loaded = false;
          }
        }
        if (!loaded && sceneId !== GLOBAL_SCENE_ID) {
          Blockly.serialization.workspaces.load(
            isScriptModuleKey(sceneId)
              ? buildEmptyScriptModuleWorkspace()
              : buildSceneStarterWorkspace(isPrimary),
            ws
          );
        }
        ws.clearUndo();
        loadedSceneIdRef.current = sceneId;
        hasEditedSceneRef.current = false;
      } finally {
        Blockly.Events.enable();
        suppressSyncRef.current = false;
      }
      syncWorkspaceToRuntime(ws, sceneId, false);
      const pendingBlockId = pendingFocusBlockIdRef.current;
      if (pendingBlockId) {
        pendingFocusBlockIdRef.current = null;
        window.requestAnimationFrame(() => {
          const currentWs = workspaceRef.current;
          if (!currentWs) return;
          const targetBlk = currentWs.getBlockById(pendingBlockId);
          if (targetBlk) {
            currentWs.centerOnBlock(pendingBlockId);
            if ('select' in targetBlk && typeof targetBlk.select === 'function') {
              targetBlk.select();
            }
          }
        });
      }
    },
    [cartridgeId, syncWorkspaceToRuntime]
  );

  // Hydrate missing scenes & reload live canvas when a fresh disk/demo replaces blocklyWorkspaces externally
  useEffect(() => {
    if (!blocklyWorkspaces) {
      prevWorkspacesPropRef.current = '';
      return;
    }
    const incomingSig = Object.entries(blocklyWorkspaces)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${v.length}:${v.slice(0, 24)}:${v.slice(-24)}`)
      .join('|');
    const prevSig = prevWorkspacesPropRef.current;
    prevWorkspacesPropRef.current = incomingSig;

    const isExternalReplace =
      prevSig !== '' &&
      incomingSig !== prevSig &&
      incomingSig !== lastEmittedWorkspacesRef.current;

    let seededActive = false;
    try {
      for (const [sid, rawJson] of Object.entries(blocklyWorkspaces)) {
        const key = getSceneStorageKey(cartridgeId, sid);
        if ((isExternalReplace || !window.localStorage.getItem(key)) && rawJson) {
          window.localStorage.setItem(key, rawJson);
          if (sid === activeSceneIdRef.current) seededActive = true;
        }
      }
    } catch {
      // ignore storage errors
    }

    const ws = workspaceRef.current;
    if (isExternalReplace) {
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
      setBlocklyScriptCatalog(listScriptModules(blocklyWorkspaces));
      setExtraModuleKeys([]);
      setEditingGlobal(false);
      setActiveModuleKey(null);
      if (ws && activeSceneIdRef.current) {
        loadSceneIntoWorkspace(ws, activeSceneIdRef.current);
      }
    } else if (seededActive && ws && activeSceneIdRef.current) {
      loadSceneIntoWorkspace(ws, activeSceneIdRef.current);
    }
  }, [cartridgeId, blocklyWorkspaces, loadSceneIntoWorkspace]);

  // Refresh dynamic dropdown labels when assets change (e.g. user creates or renames a Sprite in Paint/Assets)
  useEffect(() => {
    setBlocklyAssetCatalog(assets);
    const ws = workspaceRef.current;
    if (!ws) return;
    Blockly.Events.disable();
    try {
      for (const block of ws.getAllBlocks(false)) {
        for (const fieldName of ['SPRITE', 'BACKDROP', 'SOUND', 'MODEL', 'MUSIC']) {
          const field = block.getField(fieldName);
          if (field instanceof Blockly.FieldDropdown) {
            const curVal = field.getValue();
            field.getOptions(false);
            if (curVal) {
              field.setValue(curVal);
            }
          }
        }
      }
    } finally {
      Blockly.Events.enable();
    }
    setGeneratedCode(generateReadableBlockCode(ws));
  }, [assets]);

  // Refresh dynamic SCENE dropdown labels & recompile whenever scenes list changes (add/rename/delete/reorder)
  useEffect(() => {
    setBlocklySceneCatalog(scenes);
    const ws = workspaceRef.current;
    if (!ws) return;
    const validIds = new Set(scenes.map((s) => s.id));
    let didRepairSceneField = false;
    Blockly.Events.disable();
    try {
      for (const block of ws.getAllBlocks(false)) {
        const field = block.getField('SCENE');
        if (field instanceof Blockly.FieldDropdown) {
          const curVal = field.getValue();
          field.getOptions(false);
          if (curVal && validIds.has(curVal)) {
            field.setValue(curVal);
          } else if (scenes[0]) {
            field.setValue(scenes[0].id);
            didRepairSceneField = true;
          }
        }
      }
    } finally {
      Blockly.Events.enable();
    }
    syncWorkspaceToRuntime(ws, getCurrentTabKey(), didRepairSceneField);
  }, [scenes, getCurrentTabKey, syncWorkspaceToRuntime]);

  // Refresh dynamic SCRIPT dropdown options whenever script module tabs are added or removed
  useEffect(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const validModKeys = new Set(scriptModuleKeysRef.current);
    Blockly.Events.disable();
    try {
      for (const block of ws.getAllBlocks(false)) {
        if (block.type !== 'craft_import_script') continue;
        const field = block.getField('SCRIPT');
        if (field instanceof Blockly.FieldDropdown) {
          const curVal = field.getValue();
          field.getOptions(false);
          if (curVal && validModKeys.has(curVal)) {
            field.setValue(curVal);
          }
        }
      }
    } finally {
      Blockly.Events.enable();
    }
  }, [scriptModulesSignature]);

  // Override browser window.prompt for Blockly Variables so creation works inside iframes
  useEffect(() => {
    Blockly.dialog.setPrompt((message, defaultValue, callback) => {
      setVarPromptInput(defaultValue || '');
      setVarPrompt({ message, defaultValue, callback });
    });
    Blockly.dialog.setAlert((_message, callback) => {
      callback?.();
    });
    Blockly.dialog.setConfirm((_message, callback) => {
      callback(true);
    });
  }, []);

  // Inject Google Blockly Zelos Workspace
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    ensureCraftBlocksRegistered();
    setBlocklyAssetCatalog(assetsRef.current);
    setBlocklySceneCatalog(scenesRef.current);

    // Replace Blockly's chunky default 15px scrollbars with slim PULSAR scrollbars
    (Blockly.Scrollbar as unknown as { scrollbarThickness: number }).scrollbarThickness = 7;

    const ws = Blockly.inject(container, {
      toolbox: CRAFT_TOOLBOX,
      theme: getCraftBlocklyTheme(themeRef.current),
      renderer: 'zelos',
      plugins: {
        flyoutsVerticalToolbox: CraftFixedScaleFlyout,
      },
      sounds: false,
      trashcan: true,
      grid: {
        spacing: 20,
        length: 1.5,
        colour: '#3B3150',
        snap: true,
      },
      zoom: {
        controls: true,
        wheel: true,
        startScale: FIXED_FLYOUT_SCALE,
        maxScale: 1.8,
        minScale: 0.35,
        scaleSpeed: 1.12,
      },
      move: {
        scrollbars: { horizontal: true, vertical: true },
        drag: true,
        wheel: false,
      },
    });

    workspaceRef.current = ws;

    const initialSceneId = activeSceneIdRef.current || scenesRef.current[0]?.id || DEFAULT_SCENE_ID;
    loadSceneIntoWorkspace(ws, initialSceneId);

    let debounceTimer: number | null = null;
    const onWorkspaceChange = (event: Blockly.Events.Abstract) => {
      if (event.type === Blockly.Events.TOOLBOX_ITEM_SELECT && !applyingSearchRef.current) {
        searchOpenedFlyoutRef.current = false;
        setBlockSearchQuery('');
      }
      if (suppressSyncRef.current) return;
      if (
        event.isUiEvent ||
        event.type === Blockly.Events.FINISHED_LOADING ||
        event.type === Blockly.Events.VIEWPORT_CHANGE ||
        event.type === Blockly.Events.TOOLBOX_ITEM_SELECT
      ) {
        return;
      }
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      hasEditedSceneRef.current = true;
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (workspaceRef.current) {
          syncWorkspaceToRuntime(workspaceRef.current);
        }
      }, 90);
    };

    ws.addChangeListener(onWorkspaceChange);

    openBlockTransferRef.current = (block, mode) => {
      if (block.isInFlyout || block.isShadow() || block.workspace.isReadOnly()) return;
      const payload = serializeBlockStackForTransfer(block, block.workspace);
      if (!payload) return;
      setBlockTransfer({ block, payload, mode });
    };

    const registerTransferContextMenu = (
      id: string,
      displayText: string,
      weight: number,
      mode: 'copy' | 'move'
    ) => {
      try {
        if (Blockly.ContextMenuRegistry.registry.getItem(id)) {
          Blockly.ContextMenuRegistry.registry.unregister(id);
        }
        Blockly.ContextMenuRegistry.registry.register({
          id,
          scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
          displayText,
          weight,
          preconditionFn(scope) {
            const blk = scope.block;
            if (!blk || blk.isInFlyout || blk.isShadow() || blk.workspace.isReadOnly()) {
              return 'hidden';
            }
            return 'enabled';
          },
          callback(scope) {
            if (!scope.block) return;
            openBlockTransferRef.current?.(scope.block, mode);
          },
        });
      } catch {
        // ignore duplicate registration issues
      }
    };

    copyBlockSnippetRef.current = (block) => {
      if (block.isInFlyout || block.isShadow() || block.workspace.isReadOnly()) return;
      const snippet = serializeBlockToSnippet(block, block.workspace, block.type);
      if (!snippet) {
        onNotify?.('Could not export that block stack.');
        return;
      }
      const text = formatBlockSnippetText(snippet);
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text).catch(() => undefined);
      }
      soundEngine.playSfx('powerup');
      onNotify?.(`Copied ${snippet.blockCount} blocks as a BBS/Store snippet!`);
    };

    registerTransferContextMenu(BLOCK_COPY_MENU_ID, 'Copy to Tab…', 5, 'copy');
    registerTransferContextMenu(BLOCK_MOVE_MENU_ID, 'Move to Tab…', 5.1, 'move');

    try {
      if (Blockly.ContextMenuRegistry.registry.getItem(BLOCK_COPY_SNIPPET_MENU_ID)) {
        Blockly.ContextMenuRegistry.registry.unregister(BLOCK_COPY_SNIPPET_MENU_ID);
      }
      Blockly.ContextMenuRegistry.registry.register({
        id: BLOCK_COPY_SNIPPET_MENU_ID,
        scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
        displayText: 'Copy Block Snippet',
        weight: 5.2,
        preconditionFn(scope) {
          const blk = scope.block;
          if (!blk || blk.isInFlyout || blk.isShadow() || blk.workspace.isReadOnly()) {
            return 'hidden';
          }
          return 'enabled';
        },
        callback(scope) {
          if (!scope.block) return;
          copyBlockSnippetRef.current?.(scope.block);
        },
      });
    } catch {
      // ignore duplicate registration issues
    }

    const ro = new ResizeObserver(() => {
      Blockly.svgResize(ws);
    });
    ro.observe(container);

    let disposed = false;
    const rafId = window.requestAnimationFrame(() => Blockly.svgResize(ws));
    void document.fonts?.ready.then(() => {
      if (disposed || workspaceRef.current !== ws) return;
      ws.refreshTheme();
      ws.render();
      Blockly.svgResize(ws);
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
      ro.disconnect();
      ws.removeChangeListener(onWorkspaceChange);
      openBlockTransferRef.current = null;
      copyBlockSnippetRef.current = null;
      try {
        if (Blockly.ContextMenuRegistry.registry.getItem(BLOCK_COPY_MENU_ID)) {
          Blockly.ContextMenuRegistry.registry.unregister(BLOCK_COPY_MENU_ID);
        }
        if (Blockly.ContextMenuRegistry.registry.getItem(BLOCK_MOVE_MENU_ID)) {
          Blockly.ContextMenuRegistry.registry.unregister(BLOCK_MOVE_MENU_ID);
        }
        if (Blockly.ContextMenuRegistry.registry.getItem(BLOCK_COPY_SNIPPET_MENU_ID)) {
          Blockly.ContextMenuRegistry.registry.unregister(BLOCK_COPY_SNIPPET_MENU_ID);
        }
      } catch {
        // ignore unregister errors on unmount
      }
      try {
        const snapshot = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
        if (loadedSceneIdRef.current) {
          writeSceneSnapshotToStorage(cartridgeId, loadedSceneIdRef.current, snapshot);
          if (hasEditedSceneRef.current) {
            flushAllWorkspacesToCartridge(ws, loadedSceneIdRef.current);
          }
        }
      } catch {
        // ignore save errors on unmount
      }
      const ownedProgram = lastCompiledProgramRef.current;
      const stillOwnsRuntime =
        ownedProgram !== null && craftBlockRuntime.getProgram() === ownedProgram;
      const outgoingSceneId = loadedSceneIdRef.current || activeSceneIdRef.current;

      ws.dispose();
      disposeCompiledProgramWorkspaces(ownedProgram);
      lastCompiledProgramRef.current = null;
      workspaceRef.current = null;
      loadedSceneIdRef.current = null;

      // Re-compile a live headless program so Stage / Floppy launches never execute disposed blocks.
      if (stillOwnsRuntime) {
        const sceneList = scenesRef.current;
        const savedMap: Record<string, string> = {};
        const allFlushIds = [
          GLOBAL_SCENE_ID,
          ...scriptModuleKeysRef.current,
          ...sceneList.map((sc) => sc.id),
        ];
        for (const sid of allFlushIds) {
          try {
            const raw =
              window.localStorage.getItem(getSceneStorageKey(cartridgeId, sid)) ??
              cloudWorkspacesRef.current?.[sid];
            if (raw) savedMap[sid] = raw;
          } catch {
            // ignore storage errors
          }
        }
        const recompiled = compileHeadlessMultiSceneProgram(
          [...sceneList.map((s) => s.id), ...scriptModuleKeysRef.current],
          outgoingSceneId || sceneList[0]?.id || DEFAULT_SCENE_ID,
          savedMap,
          {
            assets: assetsRef.current,
            scenes: sceneList,
          }
        );
        craftBlockRuntime.setProgram(recompiled);
      }
    };
  }, [cartridgeId, flushAllWorkspacesToCartridge, loadSceneIntoWorkspace, syncWorkspaceToRuntime]);

  // Swap workspace cleanly when user switches active scene, Shared Global tab, or modular script tab
  useEffect(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const targetTabId = activeModuleKey || (editingGlobal ? GLOBAL_SCENE_ID : activeSceneId);
    if (loadedSceneIdRef.current === targetTabId) return;

    // Persist outgoing scene before loading incoming scene
    if (loadedSceneIdRef.current) {
      try {
        const snapshot = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
        writeSceneSnapshotToStorage(cartridgeId, loadedSceneIdRef.current, snapshot);
        if (hasEditedSceneRef.current) {
          flushAllWorkspacesToCartridge(ws, loadedSceneIdRef.current);
        }
      } catch {
        // ignore storage errors
      }
    }

    setEditingAssetId(undefined);
    setEditingAssetName(null);
    loadSceneIntoWorkspace(ws, targetTabId);
  }, [activeSceneId, editingGlobal, activeModuleKey, cartridgeId, flushAllWorkspacesToCartridge, loadSceneIntoWorkspace]);

  useEffect(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    ws.setTheme(getCraftBlocklyTheme(theme));
  }, [theme]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      if (workspaceRef.current) Blockly.svgResize(workspaceRef.current);
    });
    return () => window.cancelAnimationFrame(id);
  }, [showCodePanel]);

  const searchResult = blockSearchQuery.trim()
    ? buildBlockSearchFlyout(blockSearchQuery)
    : null;

  useEffect(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const trimmed = blockSearchQuery.trim();
    const toolbox = ws.getToolbox();
    const flyout = ws.getFlyout();
    if (!flyout) return;

    if (!trimmed) {
      if (searchOpenedFlyoutRef.current) {
        searchOpenedFlyoutRef.current = false;
        flyout.hide();
      }
      return;
    }

    const result = buildBlockSearchFlyout(trimmed);
    applyingSearchRef.current = true;
    try {
      toolbox?.clearSelection();
      searchOpenedFlyoutRef.current = true;
      flyout.show(result.items);
    } finally {
      applyingSearchRef.current = false;
    }
  }, [blockSearchQuery]);

  const openSpecialCategory = (categoryName: string) => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const toolbox = ws.getToolbox() as unknown as {
      getToolboxItems?: () => Array<{
        getName?: () => string;
      }>;
      setSelectedItem?: (item: unknown) => void;
    } | null;
    if (!toolbox?.getToolboxItems || !toolbox.setSelectedItem) return;
    const match = toolbox
      .getToolboxItems()
      .find((item) => item.getName?.().toLowerCase() === categoryName.toLowerCase());
    if (match) {
      setBlockSearchQuery('');
      searchOpenedFlyoutRef.current = false;
      toolbox.setSelectedItem(match);
    }
  };

  // Load saved Code asset from Project Assets Container back into Blockly
  useEffect(() => {
    if (!assetRequest || assetRequest.nonce === lastAssetNonceRef.current) return;
    const ws = workspaceRef.current;
    if (!ws) return;
    lastAssetNonceRef.current = assetRequest.nonce;

    const { asset } = assetRequest;
    setEditingAssetId(asset.id);
    setEditingAssetName(asset.name);

    suppressSyncRef.current = true;
    Blockly.Events.disable();
    try {
      ws.clear();
      let loaded = false;
      try {
        const savedAssetJson =
          asset.blocklyJson ||
          window.localStorage.getItem(`${ASSET_BLOCKLY_PREFIX}${asset.id}`);
        if (savedAssetJson) {
          Blockly.serialization.workspaces.load(JSON.parse(savedAssetJson), ws);
          loaded = ws.getAllBlocks(false).length > 0;
          if (asset.blocklyJson) {
            window.localStorage.setItem(`${ASSET_BLOCKLY_PREFIX}${asset.id}`, asset.blocklyJson);
          }
        }
      } catch {
        // fallback to clean workspace
      }
      if (!loaded) {
        Blockly.serialization.workspaces.load(buildEmptyStarterWorkspace(), ws);
      }
      ws.clearUndo();
    } finally {
      Blockly.Events.enable();
      suppressSyncRef.current = false;
    }
    syncWorkspaceToRuntime(ws);
    ws.scrollCenter();
  }, [assetRequest, syncWorkspaceToRuntime]);

  // Insert a block snippet forwarded from BBS or Store directly into the active tab
  useEffect(() => {
    if (!snippetInsertRequest || snippetInsertRequest.nonce === lastSnippetNonceRef.current) return;
    const ws = workspaceRef.current;
    if (!ws) return;
    lastSnippetNonceRef.current = snippetInsertRequest.nonce;

    const { snippet } = snippetInsertRequest;
    const result = appendBlockSnippetToWorkspace(snippet, ws);
    if (result.insertedBlocks > 0) {
      hasEditedSceneRef.current = true;
      syncWorkspaceToRuntime(ws, getCurrentTabKey());
      soundEngine.playSfx('powerup');
      onNotify?.(
        `Inserted ${result.insertedBlocks} blocks${snippet.title ? ` ("${snippet.title}")` : ''} into this tab!`
      );
    } else {
      onNotify?.('Could not insert any blocks from that snippet.');
    }
  }, [snippetInsertRequest, syncWorkspaceToRuntime, getCurrentTabKey, onNotify]);

  const handleCopyTabOrSelectionSnippet = () => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const activeScene = scenes.find((s) => s.id === activeSceneId);
    const selected = Blockly.getSelected();
    let snippet: PulsarBlockSnippetPayload | null = null;
    if (selected instanceof Blockly.Block && !selected.isInFlyout && !selected.isShadow()) {
      snippet = serializeBlockToSnippet(selected, ws, selected.type);
    } else {
      snippet = serializeWorkspaceToSnippet(ws, activeScene?.name ?? 'Snippet');
    }
    if (!snippet) {
      onNotify?.('No blocks to copy yet.');
      return;
    }
    const text = formatBlockSnippetText(snippet);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => undefined);
    }
    soundEngine.playSfx('powerup');
    onNotify?.(
      `Copied ${snippet.blockCount} blocks as a BBS/Store snippet! Paste it into BBS or Blocks.`
    );
  };

  const handleOpenPasteSnippetModal = () => {
    setPasteModalError(null);
    setPasteModalText('');
    setPasteModalOpen(true);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      void navigator.clipboard
        .readText()
        .then((clip) => {
          if (clip && parseBlockSnippet(clip)) {
            setPasteModalText(clip);
          }
        })
        .catch(() => undefined);
    }
  };

  const handleConfirmPasteSnippet = () => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const parsed = parseBlockSnippet(pasteModalText);
    if (!parsed) {
      setPasteModalError(
        'Invalid block snippet. Paste a ```pulsar-blocks``` block or Blockly JSON copied from BBS, Store, or Blocks.'
      );
      return;
    }
    const result = appendBlockSnippetToWorkspace(parsed, ws);
    if (result.insertedBlocks <= 0) {
      setPasteModalError('Snippet did not contain any valid blocks for this editor.');
      return;
    }
    hasEditedSceneRef.current = true;
    syncWorkspaceToRuntime(ws, getCurrentTabKey());
    soundEngine.playSfx('powerup');
    setPasteModalOpen(false);
    setPasteModalText('');
    setPasteModalError(null);
    onNotify?.(
      `Inserted ${result.insertedBlocks} blocks${parsed.title ? ` ("${parsed.title}")` : ''} into this tab!`
    );
  };

  // Spawn ready-wired Blockly block for a ProjectAsset
  const spawnBlocksForAsset = (found: ProjectAsset) => {
    const ws = workspaceRef.current;
    if (!ws) return;

    const x = 60 + Math.round(Math.random() * 80);
    const y = 90 + Math.round(Math.random() * 60);

    if (found.kind === 'sprite') {
      const actorName = found.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 16) || 'player';
      Blockly.serialization.blocks.append(
        {
          type: 'craft_spawn_actor',
          x,
          y,
          fields: { ACTOR: actorName, SPRITE: found.id },
          inputs: {
            X: { shadow: { type: 'math_number', fields: { NUM: 320 } } },
            Y: { shadow: { type: 'math_number', fields: { NUM: 176 } } },
            SIZE: { shadow: { type: 'math_number', fields: { NUM: found.width ?? 16 } } },
          },
        },
        ws
      );
      soundEngine.playSfx('powerup');
    } else if (found.kind === 'tile') {
      Blockly.serialization.blocks.append(
        {
          type: 'craft_set_tile_at',
          x,
          y,
          fields: { SPRITE: found.id, SOLID: 'OFF' },
          inputs: {
            COL: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
            ROW: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
          },
        },
        ws
      );
      soundEngine.playSfx('coin');
    } else if (found.kind === 'backdrop') {
      Blockly.serialization.blocks.append(
        {
          type: 'craft_set_backdrop',
          x,
          y,
          fields: { BACKDROP: found.id },
        },
        ws
      );
      soundEngine.playSfx('powerup');
    } else if (found.kind === 'sfx' || found.kind === 'sample') {
      Blockly.serialization.blocks.append(
        {
          type: 'craft_play_asset_sound',
          x,
          y,
          fields: { SOUND: found.id },
        },
        ws
      );
      soundEngine.playSfx('coin');
    } else if (found.kind === 'music') {
      Blockly.serialization.blocks.append(
        {
          type: 'craft_play_music',
          x,
          y,
          fields: { MUSIC: found.id, LOOP: 'ON' },
        },
        ws
      );
      soundEngine.playSfx('coin');
    } else if (found.kind === 'text') {
      Blockly.serialization.blocks.append(
        {
          type: 'craft_file_read',
          x,
          y,
          inputs: {
            NAME: { shadow: { type: 'text', fields: { TEXT: found.name } } },
          },
        },
        ws
      );
      soundEngine.playSfx('coin');
    }
    hasEditedSceneRef.current = true;
    syncWorkspaceToRuntime(ws);
  };

  const handleDropAssetOnWorkspace = (assetId: string) => {
    const found = assetsRef.current.find((a) => a.id === assetId);
    if (found) spawnBlocksForAsset(found);
  };

  const handleClearWorkspace = () => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const isPrimary = scenesRef.current[0]?.id === activeSceneIdRef.current;
    suppressSyncRef.current = true;
    Blockly.Events.disable();
    try {
      ws.clear();
      Blockly.serialization.workspaces.load(buildSceneStarterWorkspace(isPrimary), ws);
      ws.clearUndo();
    } finally {
      Blockly.Events.enable();
      suppressSyncRef.current = false;
    }
    setEditingAssetId(undefined);
    setEditingAssetName(null);
    hasEditedSceneRef.current = true;
    syncWorkspaceToRuntime(ws);
    ws.scrollCenter();
  };

  const handleAddScene = () => {
    if (scenes.length >= MAX_PROJECT_SCENES) return;
    const ws = workspaceRef.current;
    if (ws && loadedSceneIdRef.current) {
      try {
        const snapshot = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
        writeSceneSnapshotToStorage(cartridgeId, loadedSceneIdRef.current, snapshot);
      } catch {
        // ignore storage errors
      }
    }
    const nextNum = scenes.length + 1;
    const newScene = createDefaultScene(nextNum, `Scene ${nextNum}`, 0);
    onUpdateScenes({
      scenes: [...scenes, newScene],
      activeSceneId: newScene.id,
    });
    soundEngine.playSfx('coin');
  };

  const handleDuplicateScene = (sceneId: string) => {
    if (scenes.length >= MAX_PROJECT_SCENES) return;
    const source = scenes.find((s) => s.id === sceneId);
    if (!source) return;

    const ws = workspaceRef.current;
    if (ws && loadedSceneIdRef.current) {
      try {
        const snapshot = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
        writeSceneSnapshotToStorage(cartridgeId, loadedSceneIdRef.current, snapshot);
      } catch {
        // ignore storage errors
      }
    }

    const baseCopy = createDefaultScene(scenes.length + 1, `${source.name} Copy`.slice(0, 32), source.bgColorIndex);
    const clonedScene: ProjectScene = {
      ...JSON.parse(JSON.stringify(source)),
      id: baseCopy.id,
      name: `${source.name} Copy`.slice(0, 32),
    };

    const primaryId = scenes[0]?.id ?? DEFAULT_SCENE_ID;
    const sourceSnapshot = readSceneSnapshotFromStorage(
      cartridgeId,
      source.id,
      source.id === primaryId,
      cloudWorkspacesRef.current
    );
    if (sourceSnapshot) {
      writeSceneSnapshotToStorage(cartridgeId, clonedScene.id, sourceSnapshot);
    }

    onDuplicateSceneTilemap?.(source.id, clonedScene.id);

    onUpdateScenes({
      scenes: [...scenes, clonedScene],
      activeSceneId: clonedScene.id,
    });
    if (ws && sourceSnapshot) {
      flushAllWorkspacesToCartridge(ws, loadedSceneIdRef.current || activeSceneIdRef.current);
    }
    onNotify?.(`Duplicated "${source.name}" → "${clonedScene.name}"`);
    soundEngine.playSfx('coin');
  };

  const handleCommitRename = () => {
    if (!renamingSceneId) return;
    const cleaned = renameDraft.trim().slice(0, 32);
    if (cleaned) {
      onUpdateScenes({
        scenes: scenes.map((s) => (s.id === renamingSceneId ? { ...s, name: cleaned } : s)),
      });
    }
    setRenamingSceneId(null);
  };

  const handleDeleteScene = (sceneId: string) => {
    if (scenes.length <= 1) return;
    const remaining = scenes.filter((s) => s.id !== sceneId);
    const nextActive = activeSceneId === sceneId ? remaining[0].id : activeSceneId;
    const nextStart = startSceneId === sceneId ? remaining[0].id : startSceneId;
    try {
      window.localStorage.removeItem(getSceneStorageKey(cartridgeId, sceneId));
    } catch {
      // ignore storage errors
    }
    if (cloudWorkspacesRef.current) {
      const nextCloud = { ...cloudWorkspacesRef.current };
      delete nextCloud[sceneId];
      onUpdateCloudWorkspacesRef.current?.(nextCloud);
    }
    onUpdateScenes({
      scenes: remaining,
      activeSceneId: nextActive,
      startSceneId: nextStart,
    });
  };

  const handleSaveToAssets = () => {
    const ws = workspaceRef.current;
    if (!ws || !onSaveToAssets) return;
    const activeScene = scenes.find((s) => s.id === activeSceneId);
    const compiled = compileMultiSceneProgram(
      [...scenes.map((s) => s.id), ...scriptModuleKeysRef.current],
      getCurrentTabKey(),
      ws,
      (sid) =>
        readSceneSnapshotFromStorage(
          cartridgeId,
          sid,
          sid === scenes[0]?.id,
          cloudWorkspacesRef.current
        )
    );
    let blocklyJson: string | undefined;
    try {
      const serialized = JSON.stringify(Blockly.serialization.workspaces.save(ws));
      if (serialized.length <= BLOCKLY_WORKSPACE_MAX_BYTES) blocklyJson = serialized;
    } catch {
      // ignore serialization failure
    }
    const saved = onSaveToAssets({
      id: editingAssetId,
      kind: 'code',
      name:
        editingAssetName ||
        `${activeScene?.name ?? 'Scene'} (${compiled.blockCount} blocks)`,
      textBody: generatedCode.slice(0, 3900),
      ...(blocklyJson ? { blocklyJson } : {}),
      stageConfig: stageConfigRef.current,
    });
    if (saved) {
      setEditingAssetId(saved.id);
      setEditingAssetName(saved.name);
      if (blocklyJson) {
        try {
          window.localStorage.setItem(`${ASSET_BLOCKLY_PREFIX}${saved.id}`, blocklyJson);
        } catch {
          // ignore storage quota errors
        }
      }
    }
  };

  const handleSaveCodeToLibraryFolder = () => {
    const ws = workspaceRef.current;
    if (!ws) return;
    if (!onSaveToExplorerLibrary && !onSaveToLibraryFolder) return;
    const activeScene = scenes.find((s) => s.id === activeSceneId);
    let blocklyJson: string | undefined;
    try {
      const serialized = JSON.stringify(Blockly.serialization.workspaces.save(ws));
      if (serialized.length <= BLOCKLY_WORKSPACE_MAX_BYTES) blocklyJson = serialized;
    } catch {
      // ignore serialization failure
    }
    const draft: AssetDraft = {
      kind: 'code',
      name:
        editingAssetName ||
        `${activeScene?.name ?? 'Code'} (${ws.getAllBlocks(false).length} blocks)`,
      textBody: generatedCode.slice(0, 3900),
      ...(blocklyJson ? { blocklyJson } : {}),
      stageConfig: stageConfigRef.current,
    };
    if (onSaveToExplorerLibrary) {
      const saved = onSaveToExplorerLibrary(draft);
      if (saved) setEditingAssetName(saved.name);
      return;
    }
    onSaveToLibraryFolder?.(draft);
  };

  const handleRunOnStage = () => {
    const ws = workspaceRef.current;
    if (ws) {
      syncWorkspaceToRuntime(ws, getCurrentTabKey());
    }
    soundEngine.playSfx('powerup');
    onOpenStage();
    window.setTimeout(() => {
      craftBlockRuntime.triggerStart(activeSceneId);
    }, 60);
  };

  const closeVarPrompt = (accepted: boolean) => {
    if (!varPrompt) return;
    const cb = varPrompt.callback;
    const val = varPromptInput.trim();
    setVarPrompt(null);
    cb(accepted && val.length > 0 ? val : null);
  };

  const spriteCount = assets.filter((a) => a.kind === 'sprite').length;
  const tileCount = assets.filter((a) => a.kind === 'tile').length;
  const activeScene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0];

  return (
    <div
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes(ASSET_DRAG_MIME) ||
          e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME)
        ) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!dragAssetActive) setDragAssetActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragAssetActive(false);
        }
      }}
      onDrop={(e) => {
        setDragAssetActive(false);
        const libPayload = parseLibraryAssetDragData(e.dataTransfer);
        if (libPayload) {
          e.preventDefault();
          const ws = workspaceRef.current;
          if (libPayload.asset.kind === 'code' && libPayload.asset.blocklyJson && ws) {
            try {
              const parsed = JSON.parse(libPayload.asset.blocklyJson) as {
                blocks?: { blocks?: Array<Record<string, unknown>> };
              };
              const topBlocks = parsed?.blocks?.blocks ?? [];
              if (topBlocks.length > 0) {
                topBlocks.forEach((b, idx) => {
                  Blockly.serialization.blocks.append(
                    { ...b, x: 40 + idx * 32, y: 40 + idx * 48 } as Blockly.serialization.blocks.State,
                    ws
                  );
                });
                hasEditedSceneRef.current = true;
                syncWorkspaceToRuntime(ws);
                soundEngine.playSfx('powerup');
                onNotify?.(`Inserted "${libPayload.asset.name}" blocks into scene.`);
                return;
              }
            } catch {
              // ignore malformed blockly snippet
            }
          }
          if (libPayload.source === 'project') {
            handleDropAssetOnWorkspace(libPayload.asset.id);
          } else if (onSaveToAssets) {
            const { id: _ignoreId, updatedAtMs: _ignoreTs, ...draft } = libPayload.asset;
            const imported = onSaveToAssets(draft);
            if (imported) {
              spawnBlocksForAsset(imported);
            }
          }
          return;
        }
        const raw = e.dataTransfer.getData(ASSET_DRAG_MIME);
        if (!raw) return;
        e.preventDefault();
        try {
          const parsed = JSON.parse(raw) as { assetId?: string };
          if (parsed.assetId) {
            handleDropAssetOnWorkspace(parsed.assetId);
          }
        } catch {
          // ignore malformed payload
        }
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          e.stopPropagation();
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      }}
      className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--craft-surface)]"
    >
      {/* Compact PULSAR Studio Toolbar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-topbar)] px-2.5 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <div className="neu-inset-sm flex items-center gap-0.5 p-0.5 shrink-0">
            <button
              type="button"
              disabled={!canUndo}
              onClick={() => workspaceRef.current?.undo(false)}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={() => workspaceRef.current?.undo(true)}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Redo2 size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                const ws = workspaceRef.current;
                if (!ws) return;
                ws.cleanUp();
                onNotify?.('Blocks arranged neatly.');
              }}
              title="Clean Up Blocks (arrange stacks neatly)"
              aria-label="Clean Up Blocks"
              className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] transition-colors cursor-pointer"
            >
              <LayoutGrid size={12} />
            </button>
            <button
              type="button"
              onClick={handleClearWorkspace}
              title={`Clear "${activeScene?.name ?? 'Scene'}" blocks`}
              aria-label="Clear Scene Blocks"
              className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--craft-text)] hover:bg-rose-500/15 hover:text-[var(--craft-danger)] transition-colors cursor-pointer"
            >
              <Trash2 size={12} />
            </button>
          </div>

          <span className="hidden lg:inline font-pixel text-[9px] text-[var(--craft-text-muted)] truncate">
            {blockCount} {blockCount === 1 ? 'block' : 'blocks'} · {scenes.length}{' '}
            {scenes.length === 1 ? 'scene' : 'scenes'} · {spriteCount}{' '}
            {spriteCount === 1 ? 'sprite' : 'sprites'} · {tileCount}{' '}
            {tileCount === 1 ? 'tile' : 'tiles'}
            {editingAssetName ? ` · ${editingAssetName}` : ''}
          </span>
        </div>

        {/* Live Block Search */}
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="neu-inset-sm flex h-7 w-40 sm:w-52 items-center gap-1.5 px-2">
            <Search size={11} className="shrink-0 text-[var(--craft-text-muted)]" />
            <input
              ref={searchInputRef}
              data-esc-local={blockSearchQuery ? 'true' : undefined}
              type="text"
              value={blockSearchQuery}
              onChange={(e) => setBlockSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && blockSearchQuery) {
                  e.stopPropagation();
                  setBlockSearchQuery('');
                }
              }}
              placeholder="Search blocks… (Ctrl+F)"
              aria-label="Search blocks"
              className="min-w-0 flex-1 bg-transparent font-mono-tech text-[11px] text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)] outline-none"
            />
            {searchResult && (
              <span className="shrink-0 font-mono-tech text-[9px] font-bold text-[var(--craft-accent)]">
                {searchResult.totalMatches}
              </span>
            )}
            {blockSearchQuery && (
              <button
                type="button"
                onClick={() => setBlockSearchQuery('')}
                title="Clear search"
                aria-label="Clear block search"
                className="flex h-4 w-4 shrink-0 items-center justify-center text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
              >
                <X size={10} />
              </button>
            )}
          </div>
          {searchResult?.matchesVariables && (
            <button
              type="button"
              onClick={() => openSpecialCategory('Variables')}
              className="hidden md:inline-flex h-6 items-center border border-rose-600/60 bg-rose-500/15 px-1.5 font-pixel text-[8px] font-bold text-rose-800 hover:bg-rose-500/25 dark:border-[#E11D48]/50 dark:text-[#FB7185] cursor-pointer"
            >
              + Vars
            </button>
          )}
          {searchResult?.matchesFunctions && (
            <button
              type="button"
              onClick={() => openSpecialCategory('Functions')}
              className="hidden md:inline-flex h-6 items-center border border-purple-600/60 bg-purple-500/15 px-1.5 font-pixel text-[8px] font-bold text-purple-800 hover:bg-purple-500/25 dark:border-[#9333EA]/50 dark:text-[#C084FC] cursor-pointer"
            >
              + Funcs
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowProjectSearch((v) => {
                const next = !v;
                if (next && !projectSearchQuery && blockSearchQuery.trim()) {
                  setProjectSearchQuery(blockSearchQuery.trim());
                }
                return next;
              });
            }}
            title="Find placed blocks across GLOBAL, scripts, and all scenes"
            className={`neu-btn flex h-7 shrink-0 items-center gap-1 px-2 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer ${
              showProjectSearch ? 'neu-btn-active' : 'text-[var(--craft-text)]'
            }`}
          >
            <Search size={10} />
            <span className="hidden sm:inline">In Tabs</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCodePanel((v) => !v)}
            className={`flex h-7 items-center gap-1 px-2.5 font-pixel text-[10px] font-bold whitespace-nowrap transition-all cursor-pointer ${
              showCodePanel ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
            }`}
          >
            <Code2 size={12} />
            <span>Code</span>
          </button>

          {(onSaveToExplorerLibrary || onSaveToLibraryFolder || onSaveToAssets) && (
            <button
              type="button"
              onClick={
                onSaveToExplorerLibrary || onSaveToLibraryFolder
                  ? handleSaveCodeToLibraryFolder
                  : handleSaveToAssets
              }
              title="Save Blockly script to Explorer → SYSTEM / ASSETS / Blocks"
              className="neu-btn flex h-7 items-center gap-1 px-2.5 font-pixel text-[10px] font-bold text-[var(--craft-text)] whitespace-nowrap cursor-pointer"
            >
              <Save size={11} className="text-[var(--craft-accent)]" />
              <span>Save</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRunOnStage}
            className="flex h-7 items-center gap-1 rounded-[8px] bg-[var(--craft-success)] px-2.5 font-pixel text-[10px] font-bold text-white shadow-xs whitespace-nowrap hover:opacity-92 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Play size={11} />
            <span>Run on Stage</span>
          </button>
        </div>
      </div>

      {/* Multi-Scene & Modular Script Tabs Strip */}
      <div className="relative z-40 flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-2 select-none">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5">
          <button
            type="button"
            onClick={() => {
              setActiveModuleKey(null);
              setEditingGlobal(true);
            }}
            title="Shared Global Script — runs in every scene"
            className={`flex h-6 shrink-0 items-center gap-1 rounded-[6px] border px-2 font-pixel text-[10px] font-bold transition-all cursor-pointer ${
              editingGlobal && !activeModuleKey
                ? 'border-amber-700 bg-amber-600 text-white shadow-xs dark:border-amber-400'
                : 'border-amber-700/60 bg-amber-500/18 text-amber-950 hover:bg-amber-500/28 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25'
            }`}
          >
            <span>★ GLOBAL</span>
          </button>

          {scriptModules.map((mod) => {
            const isActiveMod = activeModuleKey === mod.key;
            const isImportedMod = importedModuleKeys.has(mod.key);
            return (
              <div
                key={mod.key}
                onClick={() => {
                  setEditingGlobal(false);
                  setActiveModuleKey(mod.key);
                }}
                title={
                  isImportedMod
                    ? `${mod.label} — Reusable module (runs only in scenes that import it)`
                    : `${mod.label} — Auto-runs in every scene (add an "import script" block to scope it)`
                }
                className={`group flex h-6 shrink-0 items-center gap-1 rounded-[6px] border px-2 font-pixel text-[10px] font-bold transition-all cursor-pointer ${
                  isActiveMod
                    ? 'border-cyan-800 bg-cyan-700 text-white shadow-xs dark:border-cyan-400'
                    : 'border-cyan-800/55 bg-cyan-600/16 text-cyan-950 hover:bg-cyan-600/26 dark:border-cyan-500/40 dark:bg-cyan-500/12 dark:text-cyan-200 dark:hover:bg-cyan-500/22'
                }`}
              >
                {isImportedMod && (
                  <Link2
                    size={9}
                    className={isActiveMod ? 'text-cyan-100 shrink-0' : 'text-cyan-700 dark:text-cyan-300 shrink-0'}
                  />
                )}
                <span className="max-w-[96px] truncate">{mod.label}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const nextExtra = extraModuleKeys.filter((k) => k !== mod.key);
                    setExtraModuleKeys(nextExtra);
                    try {
                      window.localStorage.removeItem(getSceneStorageKey(cartridgeId, mod.key));
                    } catch {
                      // ignore storage errors
                    }
                    if (cloudWorkspacesRef.current && mod.key in cloudWorkspacesRef.current) {
                      const nextCloud = { ...cloudWorkspacesRef.current };
                      delete nextCloud[mod.key];
                      onUpdateCloudWorkspacesRef.current?.(nextCloud);
                    }
                    if (activeModuleKey === mod.key) {
                      setActiveModuleKey(null);
                      setEditingGlobal(false);
                    }
                  }}
                  title={`Delete ${mod.label} script`}
                  aria-label={`Delete ${mod.label} script`}
                  className={`flex h-3.5 w-3.5 items-center justify-center rounded opacity-65 hover:opacity-100 cursor-pointer ${
                    isActiveMod ? 'hover:bg-white/20' : 'hover:bg-black/15 dark:hover:bg-white/20'
                  }`}
                >
                  <X size={9} />
                </button>
              </div>
            );
          })}

          {scriptModules.length < MAX_SCRIPT_MODULES && (
            <button
              type="button"
              onClick={() => setShowAddScriptMenu((v) => !v)}
              title="Add modular script tab (Player, Weapons, Enemies, Boss, HUD...)"
              className="flex h-6 shrink-0 items-center gap-0.5 rounded-[6px] border border-dashed border-cyan-800/65 bg-cyan-600/12 px-1.5 font-pixel text-[9px] font-bold text-cyan-950 hover:border-cyan-800 hover:bg-cyan-600/22 dark:border-cyan-400/50 dark:bg-cyan-500/10 dark:text-cyan-300 dark:hover:border-cyan-300 dark:hover:bg-cyan-500/20 transition-colors cursor-pointer"
            >
              <Plus size={10} />
              <span>Script</span>
            </button>
          )}

          <span className="mx-0.5 h-4 w-px shrink-0 bg-[var(--craft-divider)]" />
          {scenes.map((scene) => {
            const isActive = !editingGlobal && !activeModuleKey && scene.id === activeSceneId;
            const isStart = scene.id === startSceneId;
            const isRenaming = renamingSceneId === scene.id;

            return (
              <div
                key={scene.id}
                onClick={() => {
                  if (!isRenaming) {
                    setActiveModuleKey(null);
                    setEditingGlobal(false);
                    if (scene.id !== activeSceneId) {
                      onSelectScene(scene.id);
                    }
                  }
                }}
                onDoubleClick={() => {
                  setRenamingSceneId(scene.id);
                  setRenameDraft(scene.name);
                }}
                className={`group flex h-6 shrink-0 items-center gap-1 rounded-[6px] px-2 font-pixel text-[10px] font-bold transition-all ${
                  isActive
                    ? 'bg-[var(--craft-accent)] text-white shadow-xs'
                    : 'bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] cursor-pointer'
                }`}
              >
                {isStart && (
                  <Flag
                    size={10}
                    className={isActive ? 'text-amber-200 shrink-0' : 'text-amber-600 shrink-0'}
                  />
                )}

                {isRenaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCommitRename();
                    }}
                    className="flex items-center gap-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      autoFocus
                      data-esc-local="true"
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={handleCommitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setRenamingSceneId(null);
                        }
                      }}
                      maxLength={32}
                      className="w-24 rounded bg-white/95 px-1 py-0 font-pixel text-[10px] font-bold text-slate-900 outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save scene name"
                      className="flex h-4 w-4 items-center justify-center rounded bg-white/20 hover:bg-white/30 cursor-pointer"
                    >
                      <Check size={10} />
                    </button>
                  </form>
                ) : (
                  <span className="max-w-[110px] truncate">{scene.name}</span>
                )}

                {isActive && !isRenaming && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingSceneId(scene.id);
                        setRenameDraft(scene.name);
                      }}
                      title="Rename scene"
                      aria-label={`Rename ${scene.name}`}
                      className="ml-0.5 flex h-4 w-4 items-center justify-center rounded opacity-75 hover:bg-white/20 hover:opacity-100 cursor-pointer"
                    >
                      <Pencil size={9} />
                    </button>
                    {scenes.length < MAX_PROJECT_SCENES && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateScene(scene.id);
                        }}
                        title={`Duplicate ${scene.name} (incl. map & blocks)`}
                        aria-label={`Duplicate ${scene.name}`}
                        className="flex h-4 w-4 items-center justify-center rounded opacity-75 hover:bg-white/20 hover:opacity-100 cursor-pointer"
                      >
                        <Copy size={9} />
                      </button>
                    )}
                  </>
                )}

                {scenes.length > 1 && !isRenaming && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteScene(scene.id);
                    }}
                    title={`Delete ${scene.name}`}
                    aria-label={`Delete ${scene.name}`}
                    className={`flex h-4 w-4 items-center justify-center rounded transition-opacity cursor-pointer ${
                      isActive
                        ? 'opacity-70 hover:bg-white/20 hover:opacity-100'
                        : 'opacity-0 group-hover:opacity-75 hover:bg-rose-500/20 hover:text-[var(--craft-danger)]'
                    }`}
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            );
          })}

          {scenes.length < MAX_PROJECT_SCENES && (
            <button
              type="button"
              onClick={handleAddScene}
              title="Add new game scene (e.g. Title, Level 2, Game Over)"
              className="flex h-6 shrink-0 items-center gap-1 rounded-[6px] border border-dashed border-[var(--craft-divider)] px-2 font-pixel text-[9px] font-bold text-[var(--craft-text-muted)] hover:border-[var(--craft-accent)] hover:text-[var(--craft-accent)] transition-colors cursor-pointer"
            >
              <Plus size={11} />
              <span>Scene</span>
            </button>
          )}
        </div>

        {activeScene && activeScene.id !== startSceneId && (
          <button
            type="button"
            onClick={() => onUpdateScenes({ startSceneId: activeScene.id })}
            title="Make this scene the Start Scene when Stage resets"
            className="flex h-5 shrink-0 items-center gap-1 rounded px-1.5 font-pixel text-[9px] font-bold text-[var(--craft-text-muted)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] transition-colors cursor-pointer"
          >
            <Flag size={9} />
            <span>Set Start</span>
          </button>
        )}

        {showAddScriptMenu && (
          <AddScriptModulePopover
            newScriptName={newScriptName}
            onChangeName={setNewScriptName}
            onAddModule={(rawName) => {
              const key = makeScriptModuleKey(rawName);
              if (!extraModuleKeys.includes(key)) {
                setExtraModuleKeys((prev) => [...prev, key]);
              }
              setEditingGlobal(false);
              setActiveModuleKey(key);
              setNewScriptName('');
              setShowAddScriptMenu(false);
            }}
            onClose={() => setShowAddScriptMenu(false)}
          />
        )}
      </div>

      {/* Main Split: Real Blockly Zelos Puzzle Canvas + Optional Script Preview Drawer */}
      <div className="relative isolate z-0 flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={hostRef}
          className="craft-blockly-host relative h-full min-h-0 min-w-0 flex-1 overflow-hidden"
        />

        {dragAssetActive && (
          <div className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-sky-500 bg-sky-950/30">
            <div className="rounded-lg border border-sky-300/70 bg-[#0F172A]/92 px-4 py-2 font-pixel text-[11px] font-bold text-sky-100 shadow-lg">
              Drop Sprite, Backdrop, Sound, Music, or Text to create block
            </div>
          </div>
        )}

        {showCodePanel && (
          <aside className="flex w-[256px] shrink-0 flex-col border-l border-[var(--craft-divider)] bg-[var(--craft-elevated)]">
            <div className="flex h-8 shrink-0 items-center justify-between border-b border-[var(--craft-divider)] px-2.5">
              <span className="font-pixel text-[10px] font-bold text-[var(--craft-text)] truncate">
                {activeScene?.name ?? 'Scene'} Script
              </span>
              <button
                type="button"
                onClick={() => setShowCodePanel(false)}
                aria-label="Close code view"
                className="flex h-5 w-5 items-center justify-center rounded text-[var(--craft-text-muted)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-text)] cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)]/55 px-2 py-1.5">
              <button
                type="button"
                onClick={handleCopyTabOrSelectionSnippet}
                title="Copy selected block stack (or full tab) as a BBS/Store snippet"
                className="neu-btn inline-flex flex-1 items-center justify-center gap-1 px-2 py-1 font-tracker-mono text-[9.5px] font-bold text-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
              >
                <Copy size={10} />
                <span>Copy Blocks</span>
              </button>
              <button
                type="button"
                onClick={handleOpenPasteSnippetModal}
                title="Paste a ```pulsar-blocks``` snippet copied from BBS, Store, or Blocks"
                className="neu-btn inline-flex flex-1 items-center justify-center gap-1 px-2 py-1 font-tracker-mono text-[9.5px] font-bold text-[var(--craft-text)] cursor-pointer whitespace-nowrap"
              >
                <ClipboardPaste size={10} />
                <span>Paste Blocks</span>
              </button>
            </div>
            <pre className="craft-scroll min-h-0 flex-1 overflow-auto p-2.5 font-tracker-mono text-[10.5px] leading-relaxed text-[var(--craft-text)] select-text">
              {generatedCode}
            </pre>
            <div className="border-t border-[var(--craft-divider)] px-2.5 py-1.5 font-pixel text-[9px] text-[var(--craft-text-muted)]">
              Tip: Right-click any stack → Copy Block Snippet for BBS.
            </div>
          </aside>
        )}
      </div>

      {/* In-App Variable Name Modal */}
      {varPrompt && (
        <div
          data-esc-local="true"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              closeVarPrompt(false);
            }
          }}
          className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[1px]"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              closeVarPrompt(true);
            }}
            className="neu-window w-full max-w-[300px] p-3.5 space-y-3"
          >
            <div className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">
              {varPrompt.message || 'New Variable Name'}
            </div>
            <input
              autoFocus
              type="text"
              value={varPromptInput}
              onChange={(e) => setVarPromptInput(e.target.value)}
              placeholder="e.g. score"
              maxLength={32}
              className="neu-inset-sm w-full px-2.5 py-1.5 font-pixel text-[11px] text-[var(--craft-text)] outline-none"
            />
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => closeVarPrompt(false)}
                className="neu-btn px-3 py-1 font-pixel text-[10px] font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--craft-accent)] px-3 py-1 font-pixel text-[10px] font-bold text-white cursor-pointer"
              >
                OK
              </button>
            </div>
          </form>
        </div>
      )}
      {/* In-App Copy / Move Block Stack to Another Tab Modal */}
      {blockTransfer && (() => {
        const sourceTabKey = getCurrentTabKey();
        const transferTargets: BlockTransferTarget[] = [];
        if (sourceTabKey !== GLOBAL_SCENE_ID) {
          transferTargets.push({ key: GLOBAL_SCENE_ID, label: 'GLOBAL', kind: 'global' });
        }
        for (const mod of scriptModules) {
          if (mod.key !== sourceTabKey) {
            transferTargets.push({ key: mod.key, label: mod.label, kind: 'module' });
          }
        }
        for (const sc of scenes) {
          if (sc.id !== sourceTabKey) {
            transferTargets.push({
              key: sc.id,
              label: sc.name,
              kind: 'scene',
              isStart: sc.id === startSceneId,
            });
          }
        }

        const executeTransfer = (target: BlockTransferTarget) => {
          const ws = workspaceRef.current;
          if (!ws) {
            setBlockTransfer(null);
            return;
          }
          const primaryId = scenesRef.current[0]?.id ?? DEFAULT_SCENE_ID;
          let baseSnapshot = readSceneSnapshotFromStorage(
            cartridgeId,
            target.key,
            target.key === primaryId,
            cloudWorkspacesRef.current
          );
          if (!baseSnapshot && target.key !== GLOBAL_SCENE_ID) {
            baseSnapshot = isScriptModuleKey(target.key)
              ? buildEmptyScriptModuleWorkspace()
              : buildSceneStarterWorkspace(target.key === primaryId);
          }

          const { snapshot: mergedSnapshot } = mergeBlockIntoWorkspaceSnapshot(
            baseSnapshot,
            blockTransfer.payload
          );
          writeSceneSnapshotToStorage(cartridgeId, target.key, mergedSnapshot);

          if (blockTransfer.mode === 'move') {
            try {
              if (!blockTransfer.block.isDisposed()) {
                Blockly.Events.setGroup(true);
                blockTransfer.block.dispose(true);
                Blockly.Events.setGroup(false);
              }
            } catch {
              // ignore dispose errors
            }
          }

          hasEditedSceneRef.current = true;
          syncWorkspaceToRuntime(ws, sourceTabKey, true);
          flushAllWorkspacesToCartridge(ws, sourceTabKey);

          const countLabel =
            blockTransfer.payload.blockCount === 1
              ? '1 block'
              : `${blockTransfer.payload.blockCount} blocks`;
          onNotify?.(
            blockTransfer.mode === 'move'
              ? `Moved ${countLabel} to "${target.label}"`
              : `Copied ${countLabel} to "${target.label}"`
          );

          const shouldSwitch = switchAfterTransfer;
          setBlockTransfer(null);
          if (shouldSwitch) {
            if (target.kind === 'global') {
              setActiveModuleKey(null);
              setEditingGlobal(true);
            } else if (target.kind === 'module') {
              setEditingGlobal(false);
              setActiveModuleKey(target.key);
            } else {
              setActiveModuleKey(null);
              setEditingGlobal(false);
              if (target.key !== activeSceneId) {
                onSelectScene(target.key);
              }
            }
          }
        };

        return (
          <BlockTransferModal
            mode={blockTransfer.mode}
            payload={blockTransfer.payload}
            targets={transferTargets}
            switchAfterTransfer={switchAfterTransfer}
            onChangeMode={(mode) =>
              setBlockTransfer((prev) => (prev ? { ...prev, mode } : prev))
            }
            onChangeSwitchAfter={setSwitchAfterTransfer}
            onSelectTarget={executeTransfer}
            onClose={() => setBlockTransfer(null)}
          />
        );
      })()}

      {/* In-App Project-Wide Block Search Modal */}
      {showProjectSearch && (() => {
        const ws = workspaceRef.current;
        const currentKey = getCurrentTabKey();
        const primaryId = scenes[0]?.id ?? DEFAULT_SCENE_ID;
        let currentLiveSnapshot: Record<string, unknown> | null = null;
        if (ws) {
          try {
            currentLiveSnapshot = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
          } catch {
            currentLiveSnapshot = null;
          }
        }
        const readTabSnap = (key: string) =>
          key === currentKey && currentLiveSnapshot
            ? currentLiveSnapshot
            : readSceneSnapshotFromStorage(
                cartridgeId,
                key,
                key === primaryId,
                cloudWorkspacesRef.current
              );

        const hits: ProjectBlockSearchHit[] = searchBlocksAcrossTabs(projectSearchQuery, [
          { key: GLOBAL_SCENE_ID, label: 'GLOBAL', kind: 'global', snapshot: readTabSnap(GLOBAL_SCENE_ID) },
          ...scriptModules.map((mod) => ({
            key: mod.key,
            label: mod.label,
            kind: 'module' as const,
            snapshot: readTabSnap(mod.key),
          })),
          ...scenes.map((sc) => ({
            key: sc.id,
            label: sc.name,
            kind: 'scene' as const,
            snapshot: readTabSnap(sc.id),
          })),
        ]);

        const jumpToHit = (hit: ProjectBlockSearchHit) => {
          setShowProjectSearch(false);
          if (hit.tabKey === currentKey) {
            if (hit.blockId && ws) {
              const blk = ws.getBlockById(hit.blockId);
              if (blk) {
                ws.centerOnBlock(hit.blockId);
                if ('select' in blk && typeof blk.select === 'function') blk.select();
              }
            }
            return;
          }
          pendingFocusBlockIdRef.current = hit.blockId;
          if (hit.tabKind === 'global') {
            setActiveModuleKey(null);
            setEditingGlobal(true);
          } else if (hit.tabKind === 'module') {
            setEditingGlobal(false);
            setActiveModuleKey(hit.tabKey);
          } else {
            setActiveModuleKey(null);
            setEditingGlobal(false);
            onSelectScene(hit.tabKey);
          }
        };

        return (
          <ProjectBlockSearchModal
            query={projectSearchQuery}
            hits={hits}
            onChangeQuery={setProjectSearchQuery}
            onSelectHit={jumpToHit}
            onClose={() => setShowProjectSearch(false)}
          />
        );
      })()}

      {/* Paste Block Snippet Modal */}
      {pasteModalOpen && (() => {
        const previewParsed = pasteModalText.trim() ? parseBlockSnippet(pasteModalText) : null;
        return (
          <div
            data-esc-local="true"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setPasteModalOpen(false);
              }
            }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
          >
            <div className="neu-window flex w-full max-w-[460px] flex-col gap-3 rounded-xl border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] p-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardPaste size={15} className="text-[var(--craft-accent)]" />
                  <h3 className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">
                    Paste Block Snippet
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(false)}
                  aria-label="Close Paste Snippet modal"
                  className="neu-btn flex h-6 w-6 items-center justify-center cursor-pointer"
                >
                  <X size={11} />
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
                Paste a <span className="font-tracker-mono font-bold text-[var(--craft-text)]">```pulsar-blocks```</span> snippet copied from the <strong>BBS</strong>, <strong>Store</strong>, or another project tab. The real blocks and variables will be appended below your current blocks.
              </p>
              <textarea
                rows={6}
                autoFocus
                value={pasteModalText}
                onChange={(e) => {
                  setPasteModalText(e.target.value);
                  setPasteModalError(null);
                }}
                placeholder={'```pulsar-blocks\n{"format":"pulsar-blocks","version":1,...}\n```'}
                className="neu-inset-sm craft-scroll w-full resize-none px-2.5 py-2 font-tracker-mono text-[10.5px] text-[var(--craft-text)] outline-none"
              />
              {previewParsed && (
                <div className="flex items-center justify-between rounded-md border border-emerald-500/45 bg-emerald-500/10 px-2.5 py-1.5 font-tracker-mono text-[10.5px] font-bold text-emerald-400">
                  <span>
                    Ready: {previewParsed.blockCount} blocks
                    {previewParsed.title ? ` · ${previewParsed.title}` : ''}
                  </span>
                  <span>
                    {previewParsed.stacks.length} stack{previewParsed.stacks.length === 1 ? '' : 's'}
                  </span>
                </div>
              )}
              {pasteModalError && (
                <div className="rounded-md border border-[var(--craft-danger)]/50 bg-[var(--craft-danger)]/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-[var(--craft-danger)]">
                  {pasteModalError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(false)}
                  className="neu-btn px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!previewParsed}
                  onClick={handleConfirmPasteSnippet}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-3.5 py-1.5 text-[11px] font-bold text-white shadow-xs transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:brightness-110"
                >
                  <Plus size={12} />
                  <span>Insert Blocks</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
