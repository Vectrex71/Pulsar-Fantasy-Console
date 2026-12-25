import { describe, expect, it } from 'vitest';
import {
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
  sanitizeLibraryAsset,
  sanitizeLibraryAssets,
  serializeLibraryAssetDragData,
} from '../projectAssets';
import { importExternalFilesToAssets } from '../libraryImport';
import {
  MAX_LIBRARY_ASSETS,
  MAX_SHORTCUT_POSITIONS,
  MAX_USER_FOLDERS,
} from '../../types/craft';

describe('libraryAssets sanitization and drag payload', () => {
  it('keeps expected caps for desktop folders, shortcuts, and library assets', () => {
    expect(MAX_USER_FOLDERS).toBe(64);
    expect(MAX_SHORTCUT_POSITIONS).toBe(96);
    expect(MAX_LIBRARY_ASSETS).toBe(200);
  });

  it('sanitizes valid library assets, preserves folderId, and clamps blocklyJson length', () => {
    const oversizedBlockly = 'x'.repeat(520_000);
    const cleaned = sanitizeLibraryAsset({
      id: 'lib_code_intro',
      kind: 'code',
      name: '  Intro Sequence  ',
      folderId: 'folder_code_1',
      blocklyJson: oversizedBlockly,
      textBody: '// intro script',
      updatedAtMs: 1700000000000,
    });

    expect(cleaned).not.toBeNull();
    expect(cleaned?.id).toBe('lib_code_intro');
    expect(cleaned?.name).toBe('Intro Sequence');
    expect(cleaned?.folderId).toBe('folder_code_1');
    expect(cleaned?.blocklyJson?.length).toBe(512_000);
    expect(cleaned?.textBody).toBe('// intro script');
  });

  it('rejects invalid library asset IDs or kinds and drops invalid folderIds', () => {
    expect(
      sanitizeLibraryAsset({
        id: 'bad id with spaces!',
        kind: 'sprite',
        name: 'Logo',
      })
    ).toBeNull();

    expect(
      sanitizeLibraryAsset({
        id: 'lib_1',
        kind: 'invalid_kind',
        name: 'Logo',
      })
    ).toBeNull();

    const withBadFolder = sanitizeLibraryAsset({
      id: 'lib_note_1',
      kind: 'text',
      name: 'Notes',
      folderId: 'bad folder / id',
      textBody: 'Hello',
    });
    expect(withBadFolder).not.toBeNull();
    expect(withBadFolder?.folderId).toBeUndefined();
  });

  it('deduplicates library assets and enforces cap', () => {
    const raw = Array.from({ length: MAX_LIBRARY_ASSETS + 15 }, (_, idx) => ({
      id: `lib_item_${idx}`,
      kind: 'text',
      name: `Note ${idx}`,
      textBody: `Body ${idx}`,
      updatedAtMs: 1700000000000 + idx,
    }));
    raw.unshift({
      id: 'lib_item_0',
      kind: 'text',
      name: 'Duplicate First',
      textBody: 'First wins',
      updatedAtMs: 1700000000000,
    });

    const list = sanitizeLibraryAssets(raw);
    expect(list.length).toBe(MAX_LIBRARY_ASSETS);
    expect(list[0].name).toBe('Duplicate First');
  });

  it('round-trips library drag payloads through DataTransfer mock', () => {
    const serialized = serializeLibraryAssetDragData({
      source: 'library',
      libraryAssetId: 'lib_hero_logo',
      asset: {
        id: 'lib_hero_logo',
        kind: 'sprite',
        name: 'Studio Logo',
        width: 16,
        height: 16,
        layers: [
          {
            id: 'layer-1',
            name: 'Base',
            visible: true,
            pixelsRle: '5:16,-1:240',
          },
        ],
        updatedAtMs: 1700000000123,
      },
    });

    const mockDt = {
      getData: (mime: string) => (mime === LIBRARY_ASSET_DRAG_MIME ? serialized : ''),
    } as unknown as DataTransfer;

    const parsed = parseLibraryAssetDragData(mockDt);
    expect(parsed).not.toBeNull();
    expect(parsed?.source).toBe('library');
    expect(parsed?.libraryAssetId).toBe('lib_hero_logo');
    expect(parsed?.asset.name).toBe('Studio Logo');
    expect(parsed?.asset.kind).toBe('sprite');
  });

  it('imports external text and Blockly JSON files into asset drafts', async () => {
    const noteFile = new File(['Level 1 boss spawns at x=240.'], 'Design_Notes.txt', {
      type: 'text/plain',
    });
    const blocklyFile = new File(
      [JSON.stringify({ blocks: { languageVersion: 0, blocks: [{ type: 'craft_event_start' }] } })],
      'Intro_Logic.json',
      { type: 'application/json' }
    );

    const drafts = await importExternalFilesToAssets([noteFile, blocklyFile]);
    expect(drafts.length).toBe(2);
    expect(drafts[0].kind).toBe('text');
    expect(drafts[0].name).toBe('Design_Notes');
    expect(drafts[0].textBody).toBe('Level 1 boss spawns at x=240.');

    expect(drafts[1].kind).toBe('code');
    expect(drafts[1].name).toBe('Intro_Logic');
    expect(drafts[1].blocklyJson).toContain('craft_event_start');
  });

  it('accepts dedicated 16x16 tile assets in sanitizeLibraryAsset', () => {
    const cleaned = sanitizeLibraryAsset({
      id: 'lib_tile_brick',
      kind: 'tile',
      name: '  Brick Wall  ',
      width: 16,
      height: 16,
      layers: [
        {
          id: 'layer-1',
          name: 'Tile 1',
          visible: true,
          pixelsRle: '3:256',
        },
      ],
      updatedAtMs: 1700000000500,
    });

    expect(cleaned).not.toBeNull();
    expect(cleaned?.kind).toBe('tile');
    expect(cleaned?.name).toBe('Brick Wall');
    expect(cleaned?.width).toBe(16);
    expect(cleaned?.height).toBe(16);
  });
});
