import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Resolves asset references in prompts by replacing placeholders with actual asset data.
 *
 * Supported patterns:
 * - {{asset:assetId}} - Replaced with the asset's description and fileUrl (looked up by ID)
 * - {{asset:assetName}} - Replaced with the asset's description and fileUrl (looked up by name)
 * - {{character:name}} - Replaced with CHARACTER-type asset's description and fileUrl
 *
 * @param prompt - The raw prompt string containing placeholders
 * @param projectId - The project ID to scope asset lookups
 * @returns The resolved prompt string with all placeholders replaced
 */
export async function resolvePrompt(prompt: string, projectId: string): Promise<string> {
  let resolved = prompt;

  // Pattern: {{asset:identifier}} - could be an ID (uuid) or a name
  const assetPattern = /\{\{asset:([^}]+)\}\}/g;
  const assetMatches = [...resolved.matchAll(assetPattern)];

  for (const match of assetMatches) {
    const identifier = match[1].trim();
    const fullMatch = match[0];

    // Try to find by ID first (UUID pattern), then by name
    const isUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);

    let asset;
    if (isUUID) {
      asset = await prisma.asset.findUnique({
        where: { id: identifier },
      });
    }

    // If not found by ID, try by name within the project
    if (!asset) {
      asset = await prisma.asset.findFirst({
        where: {
          name: { equals: identifier, mode: 'insensitive' },
          OR: [{ projectId }, { projectId: null }],
        },
      });
    }

    if (asset) {
      const replacement = buildAssetDescription(asset.name, asset.description, asset.fileUrl);
      resolved = resolved.replace(fullMatch, replacement);
    } else {
      console.warn(
        `[promptResolver] Asset not found for identifier: "${identifier}" in project ${projectId}`,
      );
      // Leave the placeholder as-is if not found, but add a note
      resolved = resolved.replace(fullMatch, `[Asset "${identifier}" not found]`);
    }
  }

  // Pattern: {{character:name}} - specifically looks for CHARACTER-type assets
  const characterPattern = /\{\{character:([^}]+)\}\}/g;
  const characterMatches = [...resolved.matchAll(characterPattern)];

  for (const match of characterMatches) {
    const characterName = match[1].trim();
    const fullMatch = match[0];

    const asset = await prisma.asset.findFirst({
      where: {
        name: { equals: characterName, mode: 'insensitive' },
        type: 'CHARACTER',
        OR: [{ projectId }, { projectId: null }],
      },
    });

    if (asset) {
      const replacement = buildAssetDescription(asset.name, asset.description, asset.fileUrl);
      resolved = resolved.replace(fullMatch, replacement);
    } else {
      console.warn(
        `[promptResolver] Character asset not found: "${characterName}" in project ${projectId}`,
      );
      resolved = resolved.replace(fullMatch, `[Character "${characterName}" not found]`);
    }
  }

  return resolved;
}

/**
 * Build a human-readable description string from asset data.
 */
function buildAssetDescription(
  name: string,
  description: string | null,
  fileUrl: string | null,
): string {
  const parts: string[] = [name];

  if (description) {
    parts.push(`(${description})`);
  }

  if (fileUrl) {
    parts.push(`[ref: ${fileUrl}]`);
  }

  return parts.join(' ');
}
