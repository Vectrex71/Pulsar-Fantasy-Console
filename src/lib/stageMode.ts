export type StageViewMode = 'play' | 'dev';

export type StageLaunchReason =
  | 'explorer-launch'
  | 'cartridge-play'
  | 'cartridge-remix'
  | 'edit-disk'
  | 'new-project'
  | 'tile-edit'
  | 'starter-demo';

export function resolveStageModeForAction(reason: StageLaunchReason): StageViewMode {
  switch (reason) {
    case 'explorer-launch':
    case 'cartridge-play':
    case 'starter-demo':
      return 'play';
    case 'cartridge-remix':
    case 'edit-disk':
    case 'new-project':
    case 'tile-edit':
      return 'dev';
  }
}

export function shouldShowStageDevChrome(
  stageMode: StageViewMode,
  _tileEditorOpen: boolean
): boolean {
  return stageMode === 'dev';
}

export function shouldShowStageTransportInBezel(
  stageMode: StageViewMode,
  isFullscreen: boolean
): boolean {
  // OsTopBar owns the single global Play/Pause/Reset transport in normal Workbench & Studio views.
  // Inside Fullscreen DEV mode, OsTopBar is covered so Stage exposes compact local transport.
  return stageMode === 'dev' && isFullscreen;
}
