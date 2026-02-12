import { Router, Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { queueService } from '../services/queue.service';

const router = Router();
const prisma = new PrismaClient();

// POST /image - Generate image for a scene
router.post('/image', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sceneId, prompt } = req.body;

    if (!sceneId || !prompt) {
      res.status(400).json({ error: 'sceneId and prompt are required' });
      return;
    }

    // Verify scene exists
    const scene = await prisma.scene.findUniqueOrThrow({
      where: { id: sceneId },
    });

    // Create GeneratedImage record with PENDING status
    const generatedImage = await prisma.generatedImage.create({
      data: {
        sceneId,
        prompt,
        status: 'PENDING',
      },
    });

    // Enqueue image generation job
    await queueService.addImageJob({
      generatedImageId: generatedImage.id,
      sceneId,
      projectId: scene.projectId,
      prompt,
    });

    res.status(201).json(generatedImage);
  } catch (error) {
    next(error);
  }
});

// POST /video - Generate video for a scene
router.post('/video', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sceneId, imageId, prompt } = req.body;

    if (!sceneId || !prompt) {
      res.status(400).json({ error: 'sceneId and prompt are required' });
      return;
    }

    // Verify scene exists
    const scene = await prisma.scene.findUniqueOrThrow({
      where: { id: sceneId },
    });

    // Create GeneratedVideo record with PENDING status
    const generatedVideo = await prisma.generatedVideo.create({
      data: {
        sceneId,
        prompt,
        imageId: imageId || null,
        status: 'PENDING',
      },
    });

    // Enqueue video generation job
    await queueService.addVideoJob({
      generatedVideoId: generatedVideo.id,
      sceneId,
      projectId: scene.projectId,
      prompt,
      imageId: imageId || null,
    });

    res.status(201).json(generatedVideo);
  } catch (error) {
    next(error);
  }
});

// GET /image/:id - Get image generation status
router.get('/image/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const generatedImage = await prisma.generatedImage.findUniqueOrThrow({
      where: { id: id as string },
      include: {
        scene: true,
      },
    });

    res.json(generatedImage);
  } catch (error) {
    next(error);
  }
});

// GET /video/:id - Get video generation status
router.get('/video/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const generatedVideo = await prisma.generatedVideo.findUniqueOrThrow({
      where: { id: id as string },
      include: {
        scene: true,
        image: true,
      },
    });

    res.json(generatedVideo);
  } catch (error) {
    next(error);
  }
});

export default router;
