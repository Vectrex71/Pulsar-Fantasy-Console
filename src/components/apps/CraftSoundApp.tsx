import { memo, useState } from 'react';
import { LIBRARY_ASSET_DRAG_MIME, parseLibraryAssetDragData } from '../../lib/projectAssets';
import type { AssetDraft } from '../../lib/libraryImport';
import { isModMusicAsset } from '../../lib/tracker/modAssetUtils';
import { soundEngine } from '../../lib/soundEngine';
import type { DesktopFolder, LibraryAsset, ProjectAsset } from '../../types/craft';
import { ProTrackerPanel } from './sound/ProTrackerPanel';

interface CraftSoundAppProps {
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  projectAssets?: ProjectAsset[];
  libraryAssets?: LibraryAsset[];
  folders?: DesktopFolder[];
  confirmAssetOverwrite?: boolean;
  onToggleConfirmAssetOverwrite?: () => void;
  onSaveAssetToLibrary?: (
    asset: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string; folderId?: string }
  ) => LibraryAsset | null;
  onSaveToLibraryFolder?: (draft: AssetDraft) => void;
  onNotify?: (msg: string) => void;
}

export const CraftSoundApp = memo(function CraftSoundApp({
  assetRequest,
  projectAssets,
  libraryAssets,
  folders,
  confirmAssetOverwrite = true,
  onToggleConfirmAssetOverwrite,
  onSaveAssetToLibrary,
  onNotify,
}: CraftSoundAppProps) {
  const [dropRequest, setDropRequest] = useState<{ asset: ProjectAsset; nonce: number } | null>(null);
  const effectiveRequest =
    dropRequest && (!assetRequest || dropRequest.nonce >= assetRequest.nonce)
      ? dropRequest
      : assetRequest;

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const payload = parseLibraryAssetDragData(e.dataTransfer);
        if (!payload) return;
        e.preventDefault();
        if (isModMusicAsset(payload.asset)) {
          setDropRequest({ asset: payload.asset, nonce: Date.now() });
          return;
        }
        if (payload.asset.kind === 'sfx') {
          if (payload.asset.audioDataUrl && soundEngine.playAudioDataUrl(payload.asset.audioDataUrl, payload.asset.name)) {
            // played custom WAV
          } else if (payload.asset.sfxParams) {
            soundEngine.playSfxParams(payload.asset.sfxParams, payload.asset.name);
          } else {
            soundEngine.playGameSfx(payload.asset.sfxKind ?? 'coin');
          }
          onNotify?.(`Playing SFX "${payload.asset.name}".`);
        }
      }}
      className="flex h-full w-full flex-col overflow-hidden bg-[#7E848F]"
    >
      <ProTrackerPanel
        assetRequest={effectiveRequest}
        projectAssets={projectAssets}
        libraryAssets={libraryAssets}
        folders={folders}
        confirmAssetOverwrite={confirmAssetOverwrite}
        onToggleConfirmAssetOverwrite={onToggleConfirmAssetOverwrite}
        onSaveAssetToLibrary={onSaveAssetToLibrary}
        onNotify={onNotify}
      />
    </div>
  );
});
