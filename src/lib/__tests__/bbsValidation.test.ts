import { describe, expect, it } from 'vitest';
import {
  BBS_CONSTRAINTS,
  generateBbsId,
  isBbsAdminUser,
  sanitizeAvatarDataUrl,
  sanitizeBio,
  sanitizeNickname,
  sanitizeReplyBody,
  sanitizeShoutText,
  sanitizeThreadBody,
  sanitizeThreadTitle,
} from '../bbs';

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
});
