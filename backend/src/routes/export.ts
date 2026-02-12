import { Router, Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { queueService } from '../services/queue.service';

const router = Router();
const prisma = new PrismaClient();

// POST / - Create export job
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId, type, settings } = req.body;

    if (!projectId || !type) {
      res.status(400).json({ error: 'projectId and type are required' });
      return;
    }

    // Verify project exists
    await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
    });

    // Create ExportJob record with PENDING status
    const exportJob = await prisma.exportJob.create({
      data: {
        projectId,
        type,
        settings: settings || {},
        status: 'PENDING',
      },
    });

    // Enqueue export job
    await queueService.addExportJob({
      exportJobId: exportJob.id,
      projectId,
      type,
      settings: settings || {},
    });

    res.status(201).json(exportJob);
  } catch (error) {
    next(error);
  }
});

// GET / - List export jobs for a project
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId } = req.query;

    const where = projectId
      ? { projectId: projectId as string }
      : {};

    const exportJobs = await prisma.exportJob.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    res.json(exportJobs);
  } catch (error) {
    next(error);
  }
});

// GET /:id - Get export job status
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const exportJob = await prisma.exportJob.findUniqueOrThrow({
      where: { id: id as string },
      include: {
        project: true,
      },
    });

    res.json(exportJob);
  } catch (error) {
    next(error);
  }
});

export default router;
