import { describe, expect, it } from 'vitest';
import {
  collectReferencedVariableIds,
  mergeBlockIntoWorkspaceSnapshot,
  type SerializedBlockTransferPayload,
} from '../../components/apps/blocks/blockTransfer';

describe('blockTransfer helpers', () => {
  it('collects referenced variable ids across inputs and next chains', () => {
    const blockState = {
      type: 'variables_set',
      fields: { VAR: { id: 'var_score' } },
      inputs: {
        VALUE: {
          block: {
            type: 'math_arithmetic',
            inputs: {
              A: {
                block: {
                  type: 'variables_get',
                  fields: { VAR: { id: 'var_bonus' } },
                },
              },
            },
          },
        },
      },
      next: {
        block: {
          type: 'variables_set',
          fields: { VAR: { id: 'var_lives' } },
        },
      },
    };

    const ids = collectReferencedVariableIds(blockState);
    expect(Array.from(ids).sort()).toEqual(['var_bonus', 'var_lives', 'var_score']);
  });

  it('appends a block stack cleanly into an empty target workspace with variables', () => {
    const payload: SerializedBlockTransferPayload = {
      blockType: 'variables_set',
      blockCount: 2,
      blockState: {
        type: 'variables_set',
        x: 300,
        y: 250,
        fields: { VAR: { id: 'v1' } },
        next: {
          block: {
            type: 'variables_get',
            fields: { VAR: { id: 'v2' } },
          },
        },
      },
      variables: [
        { id: 'v1', name: 'score' },
        { id: 'v2', name: 'hp' },
      ],
    };

    const { snapshot, x, y } = mergeBlockIntoWorkspaceSnapshot(null, payload);
    expect(x).toBe(36);
    expect(y).toBe(28);
    const blocks = (snapshot.blocks as { blocks: Array<Record<string, unknown>> }).blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0].x).toBe(36);
    expect(blocks[0].y).toBe(28);
    expect(snapshot.variables).toEqual([
      { id: 'v1', name: 'score' },
      { id: 'v2', name: 'hp' },
    ]);
  });

  it('remaps matching variable names, stacks below existing blocks, and avoids mutating inputs', () => {
    const targetSnapshot: Record<string, unknown> = {
      blocks: {
        languageVersion: 0,
        blocks: [{ type: 'craft_event_start', x: 36, y: 120 }],
      },
      variables: [{ id: 'target_score', name: 'score' }],
    };

    const payload: SerializedBlockTransferPayload = {
      blockType: 'variables_set',
      blockCount: 1,
      blockState: {
        type: 'variables_set',
        fields: { VAR: { id: 'source_score' } },
        inputs: {
          VALUE: {
            block: {
              type: 'variables_get',
              fields: { VAR: { id: 'source_combo' } },
            },
          },
        },
      },
      variables: [
        { id: 'source_score', name: 'score' },
        { id: 'source_combo', name: 'combo' },
      ],
    };

    const { snapshot, y } = mergeBlockIntoWorkspaceSnapshot(targetSnapshot, payload);
    expect(y).toBe(260);

    const originalBlocks = (targetSnapshot.blocks as { blocks: Array<Record<string, unknown>> }).blocks;
    expect(originalBlocks).toHaveLength(1);

    const nextBlocks = (snapshot.blocks as { blocks: Array<Record<string, unknown>> }).blocks;
    expect(nextBlocks).toHaveLength(2);
    const inserted = nextBlocks[1] as {
      fields: { VAR: { id: string } };
      inputs: { VALUE: { block: { fields: { VAR: { id: string } } } } };
    };
    expect(inserted.fields.VAR.id).toBe('target_score');
    expect(inserted.inputs.VALUE.block.fields.VAR.id).toBe('source_combo');

    expect(snapshot.variables).toEqual([
      { id: 'target_score', name: 'score' },
      { id: 'source_combo', name: 'combo' },
    ]);
  });
});
