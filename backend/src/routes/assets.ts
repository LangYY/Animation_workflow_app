import { Router, Request, Response, NextFunction } from 'express';
import { PrismaClient, AssetType } from '@prisma/client';
import { singleUpload } from '../middleware/upload';

const router = Router();
const prisma = new PrismaClient();

// GET / - List assets with optional filters
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId, type } = req.query;

    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId as string;
    if (type) where.type = type as AssetType;

    const assets = await prisma.asset.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    res.json(assets);
  } catch (error) {
    next(error);
  }
});

// POST / - Create asset with file upload
router.post('/', singleUpload, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId, name, type, description, tags } = req.body;
    const file = req.file;

    const fileUrl = file ? `/uploads/${file.filename}` : undefined;

    const parsedTags: string[] = tags
      ? typeof tags === 'string'
        ? JSON.parse(tags)
        : tags
      : [];

    const asset = await prisma.asset.create({
      data: {
        projectId: projectId || null,
        name,
        type: type || 'OTHER',
        description,
        fileUrl,
        tags: parsedTags,
      },
    });

    res.status(201).json(asset);
  } catch (error) {
    next(error);
  }
});

// GET /:id - Get asset by id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const asset = await prisma.asset.findUniqueOrThrow({
      where: { id: id as string },
    });

    res.json(asset);
  } catch (error) {
    next(error);
  }
});

// PUT /:id - Update asset metadata
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name, type, description, tags, metadata } = req.body;

    const asset = await prisma.asset.update({
      where: { id: id as string },
      data: {
        ...(name !== undefined && { name }),
        ...(type !== undefined && { type }),
        ...(description !== undefined && { description }),
        ...(tags !== undefined && { tags }),
        ...(metadata !== undefined && { metadata }),
      },
    });

    res.json(asset);
  } catch (error) {
    next(error);
  }
});

// DELETE /:id - Delete asset
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    await prisma.asset.delete({
      where: { id: id as string },
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
