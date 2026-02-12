import { PrismaClient, Prisma, AssetType, Asset } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

interface CreateAssetData {
  projectId?: string;
  name: string;
  type?: AssetType;
  description?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

interface UploadedFile {
  filename: string;
  originalname: string;
  mimetype: string;
  size: number;
  path: string;
}

class AssetService {
  private uploadDir: string;

  constructor() {
    this.uploadDir = process.env.UPLOAD_DIR || './uploads';
  }

  /**
   * Create a new asset, optionally with an uploaded file.
   */
  async createAsset(data: CreateAssetData, file?: UploadedFile): Promise<Asset> {
    const fileUrl = file ? `/uploads/${file.filename}` : undefined;
    const thumbnailUrl = file ? `/uploads/thumbnails/${file.filename}` : undefined;

    const asset = await prisma.asset.create({
      data: {
        projectId: data.projectId || null,
        name: data.name,
        type: data.type || 'OTHER',
        description: data.description,
        fileUrl,
        thumbnailUrl,
        tags: data.tags || [],
        metadata: (data.metadata || {}) as Prisma.InputJsonValue,
      },
    });

    return asset;
  }

  /**
   * Get all assets belonging to a project.
   */
  async getAssetsByProject(projectId: string): Promise<Asset[]> {
    const assets = await prisma.asset.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });

    return assets;
  }

  /**
   * Get all assets of a specific type.
   */
  async getAssetsByType(type: AssetType): Promise<Asset[]> {
    const assets = await prisma.asset.findMany({
      where: { type },
      orderBy: { createdAt: 'desc' },
    });

    return assets;
  }

  /**
   * Delete an asset and clean up its file from disk.
   */
  async deleteAsset(id: string): Promise<void> {
    const asset = await prisma.asset.findUniqueOrThrow({
      where: { id },
    });

    // Clean up file from disk if it exists
    if (asset.fileUrl) {
      const filePath = path.join(this.uploadDir, path.basename(asset.fileUrl));
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log(`[AssetService] Deleted file: ${filePath}`);
        }
      } catch (err) {
        console.error(`[AssetService] Failed to delete file: ${filePath}`, err);
      }
    }

    // Clean up thumbnail if it exists
    if (asset.thumbnailUrl) {
      const thumbPath = path.join(this.uploadDir, 'thumbnails', path.basename(asset.thumbnailUrl));
      try {
        if (fs.existsSync(thumbPath)) {
          fs.unlinkSync(thumbPath);
          console.log(`[AssetService] Deleted thumbnail: ${thumbPath}`);
        }
      } catch (err) {
        console.error(`[AssetService] Failed to delete thumbnail: ${thumbPath}`, err);
      }
    }

    // Delete from database
    await prisma.asset.delete({
      where: { id },
    });
  }
}

export const assetService = new AssetService();
export default assetService;
