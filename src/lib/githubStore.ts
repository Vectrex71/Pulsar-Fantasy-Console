import { buildBinaryZipBlob } from '../os/pulsarZip';
import { buildStoreCartridgeSnapshot, getDefaultStageConfig, sanitizeFullStoreSnapshot } from './storageAdapter';
import { clampUtf8Bytes } from './utf8Bytes';
import {
  VALID_CARTRIDGE_COLORS,
  type CartridgeShellColor,
  type CraftCartridge,
  type StoreCartridgeSnapshot,
  type StoreCatalogItem,
} from '../types/craft';

export const GITHUB_STORE_OWNER = 'Vectrex71';
export const GITHUB_STORE_REPO = 'Pulsar-Store';
export const GITHUB_STORE_BRANCH = 'main';
export const GITHUB_STORE_REPO_URL = `https://github.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}`;
export const GITHUB_STORE_NEW_ISSUE_URL = `${GITHUB_STORE_REPO_URL}/issues/new`;
export const GITHUB_STORE_CATALOG_RAW_URL = `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/catalog.json`;
export const GITHUB_STORE_CATALOG_CDN_URL = `https://cdn.jsdelivr.net/gh/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}@${GITHUB_STORE_BRANCH}/catalog.json`;

export type GitHubStoreFetchStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'offline';

export interface GitHubStoreCatalogResult {
  items: StoreCatalogItem[];
  status: GitHubStoreFetchStatus;
  fetchedAtMs: number;
  sourceUrl?: string;
}

export interface StoreSubmissionFormInput {
  id?: string;
  title: string;
  category: StoreCatalogItem['category'];
  description: string;
  authorName: string;
  iconKey: string;
  tags: string[];
  cartridgeColor?: CartridgeShellColor;
  version?: string;
}

export interface StoreSubmissionPackage {
  id: string;
  slug: string;
  filename: string;
  metadataItem: StoreCatalogItem;
  fullDiskPayload: {
    schema: 'pulsar-store-disk-v1';
    id: string;
    title: string;
    shortcutLabel: string;
    authorName: string;
    description: string;
    category: StoreCatalogItem['category'];
    iconKey: string;
    tags: string[];
    version: string;
    updatedAt: string;
    cartridgeColor?: CartridgeShellColor;
    cartridgeSnapshot?: StoreCartridgeSnapshot;
  };
  prettyJson: string;
  compactJson: string;
  issueTitle: string;
  issueBody: string;
  issueUrl: string;
  embedsFullJsonInUrl: boolean;
}

const VALID_CATEGORIES = new Set<StoreCatalogItem['category']>(['tool', 'game', 'shader', 'audio']);
const MAX_GITHUB_ISSUE_URL_LEN = 7400;

function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'pulsar-disk';
}

function normalizeRemoteDiskUrl(rawUrl: unknown, id: string): string {
  if (typeof rawUrl === 'string' && /^https:\/\/(raw\.githubusercontent\.com|cdn\.jsdelivr\.net)\//i.test(rawUrl.trim())) {
    return rawUrl.trim();
  }
  if (typeof rawUrl === 'string' && rawUrl.trim().length > 0 && !rawUrl.startsWith('http')) {
    const rel = rawUrl.trim().replace(/^\.?\//, '');
    return `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/${rel}`;
  }
  return `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/disks/${encodeURIComponent(id)}.pulsar.json`;
}

export function sanitizeGitHubCatalogEntries(rawJson: unknown): StoreCatalogItem[] {
  const listRaw: unknown[] = Array.isArray(rawJson)
    ? rawJson
    : rawJson && typeof rawJson === 'object' && Array.isArray((rawJson as { disks?: unknown[] }).disks)
      ? (rawJson as { disks: unknown[] }).disks
      : rawJson && typeof rawJson === 'object' && Array.isArray((rawJson as { items?: unknown[] }).items)
        ? (rawJson as { items: unknown[] }).items
        : [];

  const defaultStage = getDefaultStageConfig();
  const seen = new Set<string>();
  const out: StoreCatalogItem[] = [];

  for (const raw of listRaw) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    const title = clampUtf8Bytes(typeof obj.title === 'string' ? obj.title.trim() : '', 64);
    const id = rawId && /^[a-zA-Z0-9_-]{1,64}$/.test(rawId) ? rawId : sanitizeSlug(title || 'disk');
    if (!title || seen.has(id)) continue;
    seen.add(id);

    const catRaw = typeof obj.category === 'string' ? obj.category.toLowerCase() : 'game';
    const category: StoreCatalogItem['category'] = VALID_CATEGORIES.has(catRaw as StoreCatalogItem['category'])
      ? (catRaw as StoreCatalogItem['category'])
      : 'game';

    const shortcutLabel =
      clampUtf8Bytes(
        typeof obj.shortcutLabel === 'string' && obj.shortcutLabel.trim()
          ? obj.shortcutLabel.trim()
          : title,
        12
      ) || title.slice(0, 12);

    const authorName =
      clampUtf8Bytes(
        typeof obj.authorName === 'string' && obj.authorName.trim()
          ? obj.authorName.trim()
          : 'PULSAR Creator',
        64
      ) || 'PULSAR Creator';

    const description =
      clampUtf8Bytes(
        typeof obj.description === 'string' ? obj.description.trim() : '',
        280
      ) || 'Community PULSAR Disk';

    const iconKey =
      clampUtf8Bytes(typeof obj.iconKey === 'string' && obj.iconKey.trim() ? obj.iconKey.trim() : 'game', 32) ||
      'game';

    const tags = Array.isArray(obj.tags)
      ? Array.from(
          new Set(
            obj.tags
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t) => clampUtf8Bytes(t.trim(), 24))
              .filter(Boolean)
              .slice(0, 8)
          )
        )
      : [];

    const cartridgeColor =
      typeof obj.cartridgeColor === 'string' &&
      VALID_CARTRIDGE_COLORS.includes(obj.cartridgeColor as CartridgeShellColor)
        ? (obj.cartridgeColor as CartridgeShellColor)
        : undefined;

    const inlineSnapshot = obj.cartridgeSnapshot
      ? sanitizeFullStoreSnapshot(obj.cartridgeSnapshot, defaultStage)
      : undefined;

    out.push({
      id,
      title,
      shortcutLabel,
      authorName,
      description,
      category,
      iconKey,
      installs: typeof obj.installs === 'number' && Number.isFinite(obj.installs) ? Math.max(0, Math.trunc(obj.installs)) : 0,
      isCommunity: true,
      tags,
      version: typeof obj.version === 'string' ? obj.version.trim().slice(0, 20) : undefined,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt.trim().slice(0, 32) : undefined,
      cartridgeColor,
      diskUrl: normalizeRemoteDiskUrl(obj.diskUrl, id),
      ...(inlineSnapshot ? { cartridgeSnapshot: inlineSnapshot } : {}),
    });
  }

  return out;
}

export async function fetchGitHubStoreCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<GitHubStoreCatalogResult> {
  const bust = options?.forceRefresh ? `?t=${Date.now()}` : '';
  const urls = [
    `${GITHUB_STORE_CATALOG_RAW_URL}${bust}`,
    `${GITHUB_STORE_CATALOG_CDN_URL}${bust}`,
  ];

  let saw404 = false;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        cache: options?.forceRefresh ? 'no-store' : 'default',
      });
      if (res.status === 404) {
        saw404 = true;
        continue;
      }
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      const items = sanitizeGitHubCatalogEntries(json);
      return {
        items,
        status: items.length > 0 ? 'ready' : 'empty',
        fetchedAtMs: Date.now(),
        sourceUrl: url,
      };
    } catch {
      // Try next CDN/raw mirror
    }
  }

  return {
    items: [],
    status: saw404 ? 'empty' : 'offline',
    fetchedAtMs: Date.now(),
  };
}

export async function hydrateStoreItemSnapshot(
  item: StoreCatalogItem
): Promise<StoreCatalogItem> {
  if (item.cartridgeSnapshot) return item;
  if (!item.diskUrl) return item;

  const candidateUrls = [item.diskUrl];
  if (item.diskUrl.startsWith('https://raw.githubusercontent.com/')) {
    const rel = item.diskUrl.replace(
      `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/`,
      ''
    );
    candidateUrls.push(
      `https://cdn.jsdelivr.net/gh/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}@${GITHUB_STORE_BRANCH}/${rel}`
    );
  }

  const defaultStage = getDefaultStageConfig();
  for (const url of candidateUrls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = (await res.json()) as Record<string, unknown>;
      const rawSnap =
        json && typeof json === 'object' && json.cartridgeSnapshot
          ? json.cartridgeSnapshot
          : json;
      const snapshot = sanitizeFullStoreSnapshot(rawSnap, defaultStage);
      if (snapshot) {
        return {
          ...item,
          cartridgeSnapshot: snapshot,
        };
      }
    } catch {
      // Try fallback mirror
    }
  }

  return item;
}

export function buildStoreSubmissionPackage(
  input: StoreSubmissionFormInput,
  sourceCartridge?: CraftCartridge
): StoreSubmissionPackage {
  const cleanTitle = clampUtf8Bytes(input.title.trim(), 64) || 'Untitled Disk';
  const slug = sanitizeSlug(cleanTitle);
  const id = input.id && /^[a-z0-9_-]{3,48}$/i.test(input.id)
    ? input.id
    : `${slug}-${Date.now().toString(36).slice(-4)}`;
  const authorName = clampUtf8Bytes(input.authorName.trim(), 64) || 'PULSAR Creator';
  const description =
    clampUtf8Bytes(input.description.trim(), 280) || 'PULSAR Community Disk';
  const version = (input.version?.trim() || sourceCartridge?.projectConfig?.version || '1.0').slice(0, 20);
  const updatedAt = new Date().toISOString().slice(0, 10);
  const tags = Array.from(
    new Set(input.tags.map((t) => clampUtf8Bytes(t.trim(), 24)).filter(Boolean))
  ).slice(0, 8);
  const cartridgeColor =
    input.cartridgeColor ?? sourceCartridge?.projectConfig?.cartridgeColor;

  const cartridgeSnapshot = sourceCartridge
    ? buildStoreCartridgeSnapshot(sourceCartridge, cleanTitle)
    : undefined;

  if (cartridgeSnapshot && cartridgeColor) {
    cartridgeSnapshot.projectConfig = {
      ...(cartridgeSnapshot.projectConfig ?? {
        stageWidth: 320,
        stageHeight: 200,
        stageGrid: false,
        coderName: authorName,
        version,
        credits: '',
        description,
        scenes: [
          {
            id: 'scene_1',
            name: 'Stage 1',
            bgColorIndex: cartridgeSnapshot.stageConfig.bgColorIndex,
          },
        ],
        activeSceneId: 'scene_1',
        startSceneId: 'scene_1',
      }),
      cartridgeColor,
      coderName: authorName,
      description,
      version,
    };
  }

  const fullDiskPayload = {
    schema: 'pulsar-store-disk-v1' as const,
    id,
    title: cleanTitle,
    shortcutLabel: cleanTitle.slice(0, 12),
    authorName,
    description,
    category: input.category,
    iconKey: input.iconKey || 'game',
    tags,
    version,
    updatedAt,
    ...(cartridgeColor ? { cartridgeColor } : {}),
    ...(cartridgeSnapshot ? { cartridgeSnapshot } : {}),
  };

  const prettyJson = JSON.stringify(fullDiskPayload, null, 2);
  const compactJson = JSON.stringify(fullDiskPayload);
  const filename = `${id}.pulsar.json`;
  const issueTitle = `[Disk] ${cleanTitle}`;

  const fullIssueBody = [
    `### PULSAR Disk Submission`,
    ``,
    `- **Disk Name:** ${cleanTitle}`,
    `- **Category:** ${input.category}`,
    `- **Author:** ${authorName}`,
    `- **Version:** ${version}`,
    ...(tags.length > 0 ? [`- **Tags:** ${tags.join(', ')}`] : []),
    ``,
    `> GitHub Action will automatically validate this JSON, publish \`disks/${filename}\`, and add it to \`catalog.json\`.`,
    ``,
    '```json',
    compactJson,
    '```',
  ].join('\n');

  const fullCandidateUrl = `${GITHUB_STORE_NEW_ISSUE_URL}?title=${encodeURIComponent(issueTitle)}&labels=disk-submission&body=${encodeURIComponent(fullIssueBody)}`;

  let embedsFullJsonInUrl = true;
  let issueBody = fullIssueBody;
  let issueUrl = fullCandidateUrl;

  if (fullCandidateUrl.length > MAX_GITHUB_ISSUE_URL_LEN) {
    embedsFullJsonInUrl = false;
    const { cartridgeSnapshot: _omitted, ...metadataOnly } = fullDiskPayload;
    issueBody = [
      `### PULSAR Disk Submission (Large Cartridge)`,
      ``,
      `- **Disk Name:** ${cleanTitle}`,
      `- **Category:** ${input.category}`,
      `- **Author:** ${authorName}`,
      `- **File to attach:** \`${filename}\``,
      ``,
      `**Note:** This cartridge contains rich graphics/assets and exceeds the GitHub URL length limit.`,
      `1. In PULSAR, click **Download .json** (\`${filename}\`).`,
      `2. Drag & drop the downloaded \`${filename}\` file into this issue description box (or click **Copy JSON** and paste it below).`,
      ``,
      '```json',
      JSON.stringify(metadataOnly, null, 2),
      '```',
    ].join('\n');
    issueUrl = `${GITHUB_STORE_NEW_ISSUE_URL}?title=${encodeURIComponent(issueTitle)}&labels=disk-submission&body=${encodeURIComponent(issueBody)}`;
  }

  const metadataItem: StoreCatalogItem = {
    id,
    title: cleanTitle,
    shortcutLabel: cleanTitle.slice(0, 12),
    authorName,
    description,
    category: input.category,
    iconKey: input.iconKey || 'game',
    installs: 0,
    isCommunity: true,
    tags,
    version,
    updatedAt,
    cartridgeColor,
    diskUrl: `disks/${filename}`,
    ...(cartridgeSnapshot ? { cartridgeSnapshot } : {}),
  };

  return {
    id,
    slug,
    filename,
    metadataItem,
    fullDiskPayload,
    prettyJson,
    compactJson,
    issueTitle,
    issueBody,
    issueUrl,
    embedsFullJsonInUrl,
  };
}

export const STORE_TEMPLATE_PUBLISH_YML = `name: Publish PULSAR Disk

on:
  issues:
    types: [opened, edited, labeled]
  workflow_dispatch:

permissions:
  contents: write
  issues: write

jobs:
  publish-disk:
    if: github.event_name == 'workflow_dispatch' || contains(github.event.issue.title, '[Disk]') || contains(join(github.event.issue.labels.*.name, ','), 'disk-submission')
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Pulsar-Store
        uses: actions/checkout@v4

      - name: Parse & Publish Disk from Issue
        id: publish-disk
        uses: actions/github-script@v7
        with:
          script: |
            const fs = require('fs');
            const path = require('path');

            if (!context.payload.issue) {
              core.info('No issue payload (manual dispatch). Exiting.');
              return;
            }

            const issue = context.payload.issue;
            const body = issue.body || '';
            let rawPayload = null;

            // 1. Check for an uploaded .json / .pulsar.json attachment URL inside the issue body
            const attachmentMatch = body.match(/https:\\/\\/github\\.com\\/user-attachments\\/files\\/[^\\s)"'>]+/i);
            if (attachmentMatch) {
              try {
                const res = await fetch(attachmentMatch[0]);
                if (res.ok) {
                  rawPayload = JSON.parse(await res.text());
                }
              } catch (err) {
                core.warning('Failed to parse attached JSON URL: ' + err.message);
              }
            }

            // 2. Fallback or override from \`\`\`json ... \`\`\` fenced block
            if (!rawPayload || !rawPayload.cartridgeSnapshot) {
              const fenceMatch = body.match(/\`\`\`json\\s*([\\s\\S]*?)\\s*\`\`\`/i);
              if (fenceMatch) {
                try {
                  const fenced = JSON.parse(fenceMatch[1]);
                  if (fenced && (!rawPayload || fenced.cartridgeSnapshot)) {
                    rawPayload = fenced;
                  }
                } catch (err) {
                  core.setFailed('Invalid JSON in issue body: ' + err.message);
                  return;
                }
              }
            }

            if (!rawPayload || typeof rawPayload !== 'object' || !rawPayload.title) {
              core.info('No valid PULSAR disk JSON found yet. Skipping auto-publish.');
              return;
            }

            const safeId = String(rawPayload.id || rawPayload.title)
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, '-')
              .replace(/^-+|-+$/g, '')
              .slice(0, 48) || ('disk-' + issue.number);

            const disksDir = path.join(process.cwd(), 'disks');
            fs.mkdirSync(disksDir, { recursive: true });

            const diskFilename = safeId + '.pulsar.json';
            const diskFilePath = path.join(disksDir, diskFilename);
            const updatedAt = new Date().toISOString().slice(0, 10);

            const diskRecord = {
              schema: 'pulsar-store-disk-v1',
              id: safeId,
              title: String(rawPayload.title).slice(0, 64),
              shortcutLabel: String(rawPayload.shortcutLabel || rawPayload.title).slice(0, 12),
              authorName: String(rawPayload.authorName || issue.user?.login || 'PULSAR Creator').slice(0, 64),
              description: String(rawPayload.description || 'PULSAR Community Disk').slice(0, 280),
              category: ['tool', 'game', 'shader', 'audio'].includes(rawPayload.category) ? rawPayload.category : 'game',
              iconKey: String(rawPayload.iconKey || 'game').slice(0, 32),
              tags: Array.isArray(rawPayload.tags) ? rawPayload.tags.slice(0, 8) : [],
              version: String(rawPayload.version || '1.0').slice(0, 20),
              updatedAt,
              ...(rawPayload.cartridgeColor ? { cartridgeColor: rawPayload.cartridgeColor } : {}),
              ...(rawPayload.cartridgeSnapshot ? { cartridgeSnapshot: rawPayload.cartridgeSnapshot } : {}),
            };

            fs.writeFileSync(diskFilePath, JSON.stringify(diskRecord, null, 2) + '\\n', 'utf8');

            const catalogPath = path.join(process.cwd(), 'catalog.json');
            let catalog = { version: 1, updatedAt, disks: [] };
            if (fs.existsSync(catalogPath)) {
              try {
                const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
                if (Array.isArray(parsed)) {
                  catalog = { version: 1, updatedAt, disks: parsed };
                } else if (parsed && Array.isArray(parsed.disks)) {
                  catalog = parsed;
                }
              } catch {
                // rebuild catalog cleanly
              }
            }

            const { cartridgeSnapshot: _snap, schema: _s, ...catalogMeta } = diskRecord;
            const entry = {
              ...catalogMeta,
              diskUrl: 'disks/' + diskFilename,
              installs: 0,
            };

            const existingIdx = catalog.disks.findIndex((d) => d.id === safeId);
            if (existingIdx >= 0) {
              entry.installs = catalog.disks[existingIdx].installs || 0;
              catalog.disks[existingIdx] = entry;
            } else {
              catalog.disks.unshift(entry);
            }
            catalog.updatedAt = updatedAt;

            fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\\n', 'utf8');
            core.setOutput('published_id', safeId);
            core.setOutput('disk_file', 'disks/' + diskFilename);

      - name: Commit & Push Updated Catalog
        if: steps.publish-disk.outputs.published_id != ''
        run: |
          git config user.name "pulsar-store-bot"
          git config user.email "actions@users.noreply.github.com"
          git add catalog.json disks/
          if ! git diff --staged --quiet; then
            git commit -m "chore(store): publish \${{ steps.publish-disk.outputs.published_id }} [skip ci]"
            git push
          fi

      - name: Confirm & Close Issue
        if: steps.publish-disk.outputs.published_id != ''
        uses: actions/github-script@v7
        with:
          script: |
            const id = '\${{ steps.publish-disk.outputs.published_id }}';
            const diskFile = '\${{ steps.publish-disk.outputs.disk_file }}';
            await github.rest.issues.createComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: context.issue.number,
              body: 'Disk **' + id + '** was automatically published at \`' + diskFile + '\` and added to \`catalog.json\`! It is now live in the PULSAR Store.'
            });
            await github.rest.issues.update({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: context.issue.number,
              state: 'closed',
              labels: ['published']
            });
`;

export const STORE_TEMPLATE_CATALOG_JSON = JSON.stringify(
  {
    version: 1,
    updatedAt: new Date().toISOString().slice(0, 10),
    disks: [],
  },
  null,
  2
);

export const STORE_TEMPLATE_README_MD = `# PULSAR Store

Community disk catalog for **PULSAR** — zero-cost, powered by GitHub + GitHub Actions.

## How It Works

1. Published disks live as JSON files inside \`disks/*.pulsar.json\`.
2. \`catalog.json\` holds the storefront index loaded automatically by PULSAR via GitHub Raw / jsDelivr.
3. Clicking **Submit a Disk -> Submit via GitHub Issue** inside PULSAR opens a pre-filled issue in this repository.
4. The GitHub Action (\`.github/workflows/publish-disk.yml\`) validates the JSON, commits \`disks/<id>.pulsar.json\`, updates \`catalog.json\`, and closes the issue automatically.

## One-Time GitHub Setup

- In **Settings -> Actions -> General -> Workflow permissions**, select **Read and write permissions** and click **Save**.
`;

export function downloadStoreRepoStarterZip(): void {
  const encoder = new TextEncoder();
  const blob = buildBinaryZipBlob([
    {
      name: '.github/workflows/publish-disk.yml',
      data: encoder.encode(STORE_TEMPLATE_PUBLISH_YML),
    },
    {
      name: 'catalog.json',
      data: encoder.encode(STORE_TEMPLATE_CATALOG_JSON + '\n'),
    },
    {
      name: 'disks/.gitkeep',
      data: encoder.encode('# PULSAR community disks (*.pulsar.json) are stored here.\n'),
    },
    {
      name: 'README.md',
      data: encoder.encode(STORE_TEMPLATE_README_MD),
    },
  ]);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Pulsar-Store-starter.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
