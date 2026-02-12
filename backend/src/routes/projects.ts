import { Router, Request, Response, NextFunction } from 'express';
import { PrismaClient, ProjectStatus } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET / - List all projects with optional status filter
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status } = req.query;

    const where = status
      ? { status: status as ProjectStatus }
      : {};

    const projects = await prisma.project.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        storyDirection: true,
        storyOutline: true,
        _count: {
          select: {
            scenes: true,
            assets: true,
          },
        },
      },
    });

    res.json(projects);
  } catch (error) {
    next(error);
  }
});

// POST / - Create project
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, description } = req.body;

    const project = await prisma.project.create({
      data: {
        name,
        description,
      },
    });

    res.status(201).json(project);
  } catch (error) {
    next(error);
  }
});

// GET /:id - Get project by id with all relations
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const project = await prisma.project.findUniqueOrThrow({
      where: { id: id as string },
      include: {
        storyDirection: true,
        storyOutline: {
          include: {
            episodes: {
              orderBy: { episodeNumber: 'asc' },
            },
          },
        },
        scenes: {
          orderBy: { sceneNumber: 'asc' },
          include: {
            generatedImages: true,
            generatedVideos: true,
          },
        },
        assets: true,
        exportJobs: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    res.json(project);
  } catch (error) {
    next(error);
  }
});

// PUT /:id - Update project
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name, description, status, settings } = req.body;

    const project = await prisma.project.update({
      where: { id: id as string },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(status !== undefined && { status }),
        ...(settings !== undefined && { settings }),
      },
    });

    res.json(project);
  } catch (error) {
    next(error);
  }
});

// DELETE /:id - Delete project
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    await prisma.project.delete({
      where: { id: id as string },
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
