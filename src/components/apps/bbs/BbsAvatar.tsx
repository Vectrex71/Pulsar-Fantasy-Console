import { sanitizeAvatarDataUrl } from '../../../lib/bbs';

interface BbsAvatarProps {
  src?: string | null;
  name?: string;
  size?: 20 | 24 | 32 | 48 | 64;
  className?: string;
}

export function BbsAvatar({ src, name = '?', size = 32, className = '' }: BbsAvatarProps) {
  const safe = sanitizeAvatarDataUrl(src);
  const initial = (name.trim()[0] || '?').toUpperCase();

  if (safe) {
    return (
      <img
        src={safe}
        alt={name}
        width={size}
        height={size}
        className={`pixelated shrink-0 border border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] object-contain ${className}`}
        style={{ width: size, height: size, imageRendering: 'pixelated' }}
        draggable={false}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] font-pixel font-bold text-[var(--craft-text)] select-none ${
        size >= 48 ? 'text-lg' : size >= 32 ? 'text-xs' : 'text-[9px]'
      } ${className}`}
    >
      {initial}
    </span>
  );
}
