import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Palette, Save, Trash2, Upload } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ProjectAsset } from '../../../types/craft';
import {
  BBS_CONSTRAINTS,
  convertImageFileToAvatar32,
  renderSpriteToAvatar32,
  saveBbsProfile,
  type BbsProfile,
} from '../../../lib/bbs';
import { BbsAvatar } from './BbsAvatar';

interface BbsProfilePanelProps {
  user: User;
  profile: BbsProfile | null;
  projectAssets: ProjectAsset[];
  onSaved: (profile: BbsProfile) => void;
  onNotify: (msg: string) => void;
}

export function BbsProfilePanel({
  user,
  profile,
  projectAssets,
  onSaved,
  onNotify,
}: BbsProfilePanelProps) {
  const [nickname, setNickname] = useState(
    () => profile?.nickname || user.displayName || ''
  );
  const [bio, setBio] = useState(() => profile?.bio || '');
  const [avatarDataUrl, setAvatarDataUrl] = useState(
    () => profile?.avatarDataUrl || ''
  );
  const [showSpritePicker, setShowSpritePicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const spriteCandidates = useMemo(
    () =>
      projectAssets.filter(
        (a) =>
          (a.kind === 'sprite' || a.kind === 'tile') &&
          Array.isArray(a.layers) &&
          a.layers.length > 0
      ),
    [projectAssets]
  );

  const handleUploadPng = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await convertImageFileToAvatar32(file);
      setAvatarDataUrl(dataUrl);
      onNotify('Avatar (32×32 PNG) loaded. Remember to save!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not import image.');
    }
  };

  const handlePickSprite = (asset: ProjectAsset) => {
    setErrorMsg('');
    const dataUrl = renderSpriteToAvatar32(asset);
    if (!dataUrl) {
      setErrorMsg('Could not convert sprite to a 32×32 PNG.');
      return;
    }
    setAvatarDataUrl(dataUrl);
    setShowSpritePicker(false);
    onNotify(`Sprite "${asset.name}" selected as avatar.`);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!user.emailVerified) {
      setErrorMsg('Please verify your email address before saving.');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveBbsProfile({
        nickname,
        bio,
        avatarDataUrl,
        existingProfile: profile,
      });
      onSaved(saved);
      onNotify('BBS profile saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-xl space-y-4 p-4">
      <div className="neu-inset-sm flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <BbsAvatar src={avatarDataUrl} name={nickname || '?'} size={64} />
          <div className="space-y-1">
            <p className="font-pixel text-[10px] font-bold text-[var(--craft-text)]">
              32×32 PIXEL AVATAR
            </p>
            <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
              Pick from PULSAR Paint or upload a PNG.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setShowSpritePicker((v) => !v)}
                className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] font-semibold cursor-pointer"
              >
                <Palette size={11} />
                <span>From Paint Project</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] font-semibold cursor-pointer"
              >
                <Upload size={11} />
                <span>Upload PNG</span>
              </button>
              {avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarDataUrl('')}
                  className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] text-[var(--craft-danger)] cursor-pointer"
                  title="Remove avatar"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={handleUploadPng}
            />
          </div>
        </div>
      </div>

      {showSpritePicker && (
        <div className="neu-inset-sm space-y-2 p-2.5">
          <p className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
            CHOOSE A SPRITE FROM THE ACTIVE PROJECT
          </p>
          {spriteCandidates.length === 0 ? (
            <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
              No sprites found in the current project yet. Draw one in PULSAR Paint!
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {spriteCandidates.map((asset) => {
                const preview = renderSpriteToAvatar32(asset);
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => handlePickSprite(asset)}
                    title={asset.name}
                    className="neu-btn flex flex-col items-center gap-1 p-1.5 cursor-pointer hover:border-[var(--craft-accent)]"
                  >
                    <BbsAvatar src={preview} name={asset.name} size={32} />
                    <span className="w-full truncate text-center font-mono-tech text-[9px] text-[var(--craft-text)]">
                      {asset.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <label className="block space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
            NICKNAME / HANDLE
          </span>
          <span className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
            {nickname.length}/{BBS_CONSTRAINTS.nicknameMax}
          </span>
        </div>
        <input
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          minLength={BBS_CONSTRAINTS.nicknameMin}
          maxLength={BBS_CONSTRAINTS.nicknameMax}
          placeholder="Your retro handle"
          required
          className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
        />
      </label>

      <label className="block space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
            SHORT BIO
          </span>
          <span className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
            {bio.length}/{BBS_CONSTRAINTS.bioMax}
          </span>
        </div>
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={BBS_CONSTRAINTS.bioMax}
          rows={3}
          placeholder="Who are you? What are you building?"
          className="neu-inset-sm w-full resize-none px-2.5 py-1.5 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
        />
      </label>

      <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
        Your email address stays private and is never shown publicly in the forum.
      </p>

      {errorMsg && (
        <p className="border border-[var(--craft-danger)]/50 bg-[var(--craft-danger)]/10 px-2.5 py-1.5 font-mono-tech text-[10px] text-[var(--craft-danger)]">
          {errorMsg}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || !user.emailVerified}
          className="neu-btn flex items-center gap-1.5 px-3.5 py-1.5 font-pixel text-[9px] font-bold text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
        >
          <Save size={12} />
          <span>{saving ? 'SAVING...' : 'SAVE PROFILE'}</span>
        </button>
      </div>
    </form>
  );
}
