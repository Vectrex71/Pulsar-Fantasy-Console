import { describe, expect, it } from 'vitest';
import {
  BBS_CONSTRAINTS,
  generateBbsId,
  isBbsAdminUser,
  parseBbsRichSegments,
  sanitizeAvatarDataUrl,
  sanitizeBio,
  sanitizeNickname,
  sanitizeReplyBody,
  sanitizeShoutText,
  sanitizeThreadBody,
  sanitizeThreadTitle,
  wasBbsItemEdited,
} from '../bbs';
import { sanitizeGitHubCatalogEntries } from '../githubStore';

describe('PULSAR BBS blueprint-synced validation helpers', () => {
  it('generates valid Firestore document IDs matching the blueprint pattern', () => {
    const id = generateBbsId('thr');
    expect(id.length).toBeGreaterThanOrEqual(5);
    expect(id.length).toBeLessThanOrEqual(BBS_CONSTRAINTS.idMaxLength);
    expect(BBS_CONSTRAINTS.idPattern.test(id)).toBe(true);
  });

  it('clamps nickname, bio, thread fields, and shoutbox messages to blueprint limits', () => {
    expect(sanitizeNickname('  Retro\nCoder  ').length).toBeLessThanOrEqual(BBS_CONSTRAINTS.nicknameMax);
    expect(sanitizeNickname('A'.repeat(60)).length).toBe(BBS_CONSTRAINTS.nicknameMax);
    expect(sanitizeBio('B'.repeat(400)).length).toBe(BBS_CONSTRAINTS.bioMax);
    expect(sanitizeThreadTitle('T'.repeat(200)).length).toBe(BBS_CONSTRAINTS.titleMax);
    expect(sanitizeThreadBody('X'.repeat(5000)).length).toBe(BBS_CONSTRAINTS.bodyMax);
    expect(sanitizeReplyBody('R'.repeat(3000)).length).toBe(BBS_CONSTRAINTS.replyMax);
    expect(sanitizeShoutText('H\nI' + 'Z'.repeat(300)).length).toBe(BBS_CONSTRAINTS.shoutMax);
  });

  it('accepts only compact PNG data URLs or empty string for 32x32 avatars', () => {
    expect(sanitizeAvatarDataUrl('')).toBe('');
    expect(sanitizeAvatarDataUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==')).toBe(
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='
    );
    expect(sanitizeAvatarDataUrl('https://evil.test/avatar.png')).toBe('');
    expect(sanitizeAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
    expect(
      sanitizeAvatarDataUrl('data:image/png;base64,' + 'A'.repeat(BBS_CONSTRAINTS.avatarMaxLength))
    ).toBe('');
  });

  it('blocks email spoofing on admin detection when email_verified is false', () => {
    expect(
      isBbsAdminUser({ uid: 'u1', email: 'hj.wuethrich@gmail.com', emailVerified: false })
    ).toBe(false);
    expect(
      isBbsAdminUser({ uid: 'u1', email: 'hj.wuethrich@gmail.com', emailVerified: true })
    ).toBe(true);
    expect(
      isBbsAdminUser({ uid: 'u2', email: 'user@example.com', emailVerified: true }, false)
    ).toBe(false);
    expect(
      isBbsAdminUser({ uid: 'u2', email: 'user@example.com', emailVerified: true }, true)
    ).toBe(true);
  });

  it('parses fenced code snippets safely into text and code segments', () => {
    const segs = parseBbsRichSegments('Intro\n```js\nconst x = 1;\n```\nOutro');
    expect(segs).toEqual([
      { type: 'text', content: 'Intro\n' },
      { type: 'code', lang: 'js', content: 'const x = 1;' },
      { type: 'text', content: '\nOutro' },
    ]);
    expect(parseBbsRichSegments('plain text only')).toEqual([
      { type: 'text', content: 'plain text only' },
    ]);
  });

  it('detects edited timestamps only when updatedAt is significantly after createdAt', () => {
    const fakeTs = (ms: number) => ({ toMillis: () => ms }) as any;
    expect(wasBbsItemEdited(fakeTs(1000), fakeTs(1500))).toBe(false);
    expect(wasBbsItemEdited(fakeTs(1000), fakeTs(15000))).toBe(true);
    expect(wasBbsItemEdited(fakeTs(1000), null)).toBe(false);
  });

  it('parses arcade flag and games array from GitHub catalog JSON', () => {
    const entries = sanitizeGitHubCatalogEntries({
      version: 1,
      games: [
        {
          id: 'star-hop',
          title: 'Star Hop',
          category: 'game',
          arcade: true,
          diskUrl: 'arcade/games/star-hop.pulsar.json',
        },
      ],
    });
    expect(entries).toHaveLength(1);
    expect(entries[0].arcade).toBe(true);
    expect(entries[0].diskUrl).toContain('arcade/games/star-hop.pulsar.json');
  });
});
