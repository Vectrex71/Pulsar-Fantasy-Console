import type { AppId } from '../../../types/craft';
import { CraftSystemIcon } from '../../os/CraftSystemIcon';
import { CraftToolIcon } from '../../os/CraftToolIcon';
import { CraftTrashIcon } from '../../os/CraftTrashIcon';

interface HelpAppIconProps {
  appId: AppId;
  size?: 'xs' | 'sm';
}

/**
 * Renders the authentic original PULSAR pixel-art icon for any app or system tool
 * inside the Help Manual without duplicating SVG definitions.
 */
export function HelpAppIcon({ appId, size = 'xs' }: HelpAppIconProps) {
  if (appId === 'craft-system') {
    return <CraftSystemIcon size={size} />;
  }
  if (appId === 'craft-trash') {
    return <CraftTrashIcon size={size} />;
  }
  return <CraftToolIcon appId={appId} size={size} />;
}
