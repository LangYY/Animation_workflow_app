import { Queue, Worker, Job } from 'bullmq';
import { PrismaClient, Prisma } from '@prisma/client';
import { nanoBananaService } from './nanobanana.service';
import { veoService } from './veo.service';

const prisma = new PrismaClient();

// Lazy import to avoid circular dependency with server.ts
let ioInstance: { to: (room: string) => { emit: (event: string, data: unknown) => void } } | null =
  null;

function getIO() {
  if (!ioInstance) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const serverModule = require('../server');
      ioInstance = serverModule.io;
    } catch {
      console.warn('[QueueService] Socket.io instance not yet available');
    }
  }
  return ioInstance;
}

// ─── Job Data Interfaces ─────────────────────────────────────────────────────

interface ImageJobData {
  generatedImageId: string;
  sceneId: string;
  projectId: string;
  prompt: string;
}

interface VideoJobData {
  generatedVideoId: string;
  sceneId: string;
  projectId: string;
  prompt: string;
  imageId: string | null;
}

interface ExportJobData {
  exportJobId: string;
  projectId: string;
  type: string;
  settings: Record<string, unknown>;
}

// ─── Queue Service ───────────────────────────────────────────────────────────

class QueueService {
  private redisOpts: { host: string; port: number; maxRetriesPerRequest: null };
  private imageQueue: Queue;
  private videoQueue: Queue;
  private exportQueue: Queue;

  constructor() {
    const redisUrl = new URL(process.env.REDIS_URL || 'redis://localhost:6379');
    this.redisOpts = {
      host: redisUrl.hostname,
      port: Number(redisUrl.port) || 6379,
      maxRetriesPerRequest: null,
    };

    // Create queues
    this.imageQueue = new Queue('image-generation', {
      connection: this.redisOpts,
    });

    this.videoQueue = new Queue('video-generation', {
      connection: this.redisOpts,
    });

    this.exportQueue = new Queue('export', {
      connection: this.redisOpts,
    });

    // Initialize workers
    this.initializeWorkers();
  }

  private initializeWorkers() {
    // Image generation worker
    new Worker<ImageJobData>(
      'image-generation',
      async (job: Job<ImageJobData>) => {
        const { generatedImageId, projectId, prompt } = job.data;

        console.log(`[Worker:image-generation] Processing job ${job.id} for image ${generatedImageId}`);

        try {
          // Update status to PROCESSING
          await prisma.generatedImage.update({
            where: { id: generatedImageId },
            data: { status: 'PROCESSING' },
          });

          // Emit processing event
          const io = getIO();
          if (io) {
            io.to(`project:${projectId}`).emit('generation:status', {
              type: 'image',
              id: generatedImageId,
              status: 'PROCESSING',
            });
          }

          // Call NanoBanana service
          const result = await nanoBananaService.generateImage({
            prompt,
            style: 'children-animation',
          });

          // Update record with result
          await prisma.generatedImage.update({
            where: { id: generatedImageId },
            data: {
              status: 'COMPLETED',
              imageUrl: result.imageUrl,
              resolvedPrompt: prompt,
              provider: 'nanobanana',
              metadata: result.metadata as Prisma.InputJsonValue,
            },
          });

          // Emit completion event
          if (io) {
            io.to(`project:${projectId}`).emit('generation:status', {
              type: 'image',
              id: generatedImageId,
              status: 'COMPLETED',
              imageUrl: result.imageUrl,
            });
          }
        } catch (error) {
          console.error(`[Worker:image-generation] Job ${job.id} failed:`, error);

          await prisma.generatedImage.update({
            where: { id: generatedImageId },
            data: {
              status: 'FAILED',
              metadata: { error: error instanceof Error ? error.message : 'Unknown error' } as Prisma.InputJsonValue,
            },
          });

          const io = getIO();
          if (io) {
            io.to(`project:${projectId}`).emit('generation:status', {
              type: 'image',
              id: generatedImageId,
              status: 'FAILED',
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }

          throw error;
        }
      },
      { connection: this.redisOpts },
    );

    // Video generation worker
    new Worker<VideoJobData>(
      'video-generation',
      async (job: Job<VideoJobData>) => {
        const { generatedVideoId, projectId, prompt, imageId } = job.data;

        console.log(`[Worker:video-generation] Processing job ${job.id} for video ${generatedVideoId}`);

        try {
          // Update status to PROCESSING
          await prisma.generatedVideo.update({
            where: { id: generatedVideoId },
            data: { status: 'PROCESSING' },
          });

          const io = getIO();
          if (io) {
            io.to(`project:${projectId}`).emit('generation:status', {
              type: 'video',
              id: generatedVideoId,
              status: 'PROCESSING',
            });
          }

          // Get reference image URL if imageId is provided
          let imageUrl: string | undefined;
          if (imageId) {
            const image = await prisma.generatedImage.findUnique({
              where: { id: imageId },
            });
            if (image?.imageUrl) {
              imageUrl = image.imageUrl;
            }
          }

          // Call Veo service
          const result = await veoService.generateVideo({
            prompt,
            imageUrl,
            duration: 5,
          });

          // Update record with result
          await prisma.generatedVideo.update({
            where: { id: generatedVideoId },
            data: {
              status: 'COMPLETED',
              videoUrl: result.videoUrl,
              resolvedPrompt: prompt,
              provider: 'veo',
              duration: 5,
              metadata: result.metadata as Prisma.InputJsonValue,
            },
          });

          if (io) {
            io.to(`project:${projectId}`).emit('generation:status', {
              type: 'video',
              id: generatedVideoId,
              status: 'COMPLETED',
              videoUrl: result.videoUrl,
            });
          }
        } catch (error) {
          console.error(`[Worker:video-generation] Job ${job.id} failed:`, error);

          await prisma.generatedVideo.update({
            where: { id: generatedVideoId },
            data: {
              status: 'FAILED',
              metadata: { error: error instanceof Error ? error.message : 'Unknown error' } as Prisma.InputJsonValue,
            },
          });

          const io = getIO();
          if (io) {
            io.to(`project:${projectId}`).emit('generation:status', {
              type: 'video',
              id: generatedVideoId,
              status: 'FAILED',
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }

          throw error;
        }
      },
      { connection: this.redisOpts },
    );

    // Export worker
    new Worker<ExportJobData>(
      'export',
      async (job: Job<ExportJobData>) => {
        const { exportJobId, projectId, type } = job.data;

        console.log(`[Worker:export] Processing job ${job.id} for export ${exportJobId}`);

        try {
          // Update status to PROCESSING
          await prisma.exportJob.update({
            where: { id: exportJobId },
            data: { status: 'PROCESSING' },
          });

          const io = getIO();
          if (io) {
            io.to(`project:${projectId}`).emit('export:status', {
              id: exportJobId,
              status: 'PROCESSING',
            });
          }

          // TODO: Implement actual export logic based on type (PDF, VIDEO, ARCHIVE)
          console.log(`[Worker:export] Processing ${type} export for project ${projectId}`);

          // Placeholder: simulate export processing time
          await new Promise((resolve) => setTimeout(resolve, 2000));

          const outputUrl = `/exports/${projectId}/${exportJobId}.${type.toLowerCase()}`;

          // Update record with result
          await prisma.exportJob.update({
            where: { id: exportJobId },
            data: {
              status: 'COMPLETED',
              outputUrl,
            },
          });

          if (io) {
            io.to(`project:${projectId}`).emit('export:status', {
              id: exportJobId,
              status: 'COMPLETED',
              outputUrl,
            });
          }
        } catch (error) {
          console.error(`[Worker:export] Job ${job.id} failed:`, error);

          await prisma.exportJob.update({
            where: { id: exportJobId },
            data: {
              status: 'FAILED',
              error: error instanceof Error ? error.message : 'Unknown error',
            },
          });

          const io = getIO();
          if (io) {
            io.to(`project:${projectId}`).emit('export:status', {
              id: exportJobId,
              status: 'FAILED',
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }

          throw error;
        }
      },
      { connection: this.redisOpts },
    );

    console.log('[QueueService] Workers initialized for: image-generation, video-generation, export');
  }

  /**
   * Add an image generation job to the queue.
   */
  async addImageJob(data: ImageJobData) {
    const job = await this.imageQueue.add('generate-image', data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
    console.log(`[QueueService] Added image generation job: ${job.id}`);
    return job;
  }

  /**
   * Add a video generation job to the queue.
   */
  async addVideoJob(data: VideoJobData) {
    const job = await this.videoQueue.add('generate-video', data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
    console.log(`[QueueService] Added video generation job: ${job.id}`);
    return job;
  }

  /**
   * Add an export job to the queue.
   */
  async addExportJob(data: ExportJobData) {
    const job = await this.exportQueue.add('process-export', data, {
      attempts: 2,
      backoff: { type: 'exponential', delay: 3000 },
    });
    console.log(`[QueueService] Added export job: ${job.id}`);
    return job;
  }
}

export const queueService = new QueueService();
export default queueService;
