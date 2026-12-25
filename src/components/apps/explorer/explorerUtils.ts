import {
  STANDARD_TOOL_IDS,
  type AppId,
  type CartridgeShellColor,
  type DesktopFolder,
  type ExplorerPath,
  type LibraryAsset,
} from '../../../types/craft';

export interface ExplorerEntry {
  key: string;
  kind: 'dir' | 'folder' | 'tool' | 'cartridge' | 'active-cart' | 'user-cart' | 'library-asset';
  label: string;
  subtitle: string;
  targetPath?: ExplorerPath;
  appId?: AppId;
  projectId?: string;
  iconKey?: string;
  cartridgeColor?: CartridgeShellColor;
  coverDataUrl?: string;
  folder?: DesktopFolder;
  libraryAsset?: LibraryAsset;
  pinned?: boolean;
}

export interface ExplorerDragPayload {
  kind: 'app' | 'project' | 'folder' | 'library-asset';
  id: string;
  sourceFolderId?: string;
}

export const STANDARD_TOOL_SET = new Set<string>(STANDARD_TOOL_IDS);

export function folderParent(folder: DesktopFolder): ExplorerPath {
  return folder.parentPath ?? '/desktop';
}

export function isUnderPath(
  folder: DesktopFolder,
  ancestor: ExplorerPath,
  foldersById: Map<string, DesktopFolder>
): boolean {
  let cursor: ExplorerPath = folderParent(folder);
  const visited = new Set<string>([folder.id]);
  while (true) {
    if (cursor === ancestor) return true;
    if (!cursor.startsWith('/folders/')) return false;
    const pid = cursor.slice('/folders/'.length);
    if (visited.has(pid)) return false;
    visited.add(pid);
    const parent = foldersById.get(pid);
    if (!parent) return false;
    cursor = folderParent(parent);
  }
}

export function parentPathOf(path: ExplorerPath, folders: DesktopFolder[]): ExplorerPath {
  if (path === '/') return '/';
  if (path === '/system/tools') return '/system';
  if (
    path === '/system' ||
    path === '/cartridges' ||
    path === '/desktop' ||
    path === '/trash' ||
    path === '/dh0'
  ) {
    return '/';
  }
  if (path.startsWith('/folders/')) {
    const fid = path.slice('/folders/'.length);
    const found = folders.find((f) => f.id === fid);
    if (!found) return '/cartridges';
    return folderParent(found);
  }
  return '/';
}

export function buildExplorerBreadcrumbs(
  path: ExplorerPath,
  folders: DesktopFolder[]
): { label: string; target: ExplorerPath }[] {
  const crumbs: { label: string; target: ExplorerPath }[] = [{ label: 'PULSAR', target: '/' }];
  if (path === '/') return crumbs;

  if (path === '/dh0') {
    crumbs.push({ label: 'DH0:', target: '/dh0' });
    return crumbs;
  }
  if (path === '/system') {
    crumbs.push({ label: 'SYSTEM', target: '/system' });
    return crumbs;
  }
  if (path === '/system/tools') {
    crumbs.push({ label: 'SYSTEM', target: '/system' });
    crumbs.push({ label: 'TOOLS', target: '/system/tools' });
    return crumbs;
  }
  if (path === '/cartridges') {
    crumbs.push({ label: 'DISKS', target: '/cartridges' });
    return crumbs;
  }
  if (path === '/desktop') {
    crumbs.push({ label: 'DESKTOP', target: '/desktop' });
    return crumbs;
  }
  if (path === '/trash') {
    crumbs.push({ label: 'TRASH', target: '/trash' });
    return crumbs;
  }

  if (path.startsWith('/folders/')) {
    const chain: { label: string; target: ExplorerPath }[] = [];
    let cursor: ExplorerPath = path;
    const visited = new Set<string>();
    while (cursor.startsWith('/folders/')) {
      const fid = cursor.slice('/folders/'.length);
      if (visited.has(fid)) break;
      visited.add(fid);
      const found = folders.find((f) => f.id === fid);
      if (!found) break;
      chain.unshift({ label: found.name, target: `/folders/${found.id}` });
      cursor = folderParent(found);
    }
    if (cursor === '/system') {
      crumbs.push({ label: 'SYSTEM', target: '/system' });
    } else if (cursor === '/system/tools') {
      crumbs.push({ label: 'SYSTEM', target: '/system' });
      crumbs.push({ label: 'TOOLS', target: '/system/tools' });
    } else if (cursor === '/cartridges') {
      crumbs.push({ label: 'DISKS', target: '/cartridges' });
    } else if (cursor === '/desktop') {
      crumbs.push({ label: 'DESKTOP', target: '/desktop' });
    }
    return [...crumbs, ...chain];
  }

  return crumbs;
}

export function resolveExplorerDisplayPath(path: ExplorerPath, folders: DesktopFolder[]): string {
  return buildExplorerBreadcrumbs(path, folders)
    .map((c) => c.label)
    .join(' / ');
}
