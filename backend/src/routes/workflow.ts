import { Router, Request, Response, NextFunction } from 'express';
import { PrismaClient, Prisma } from '@prisma/client';
import { llmService, StoryDirectionResult, StoryOutlineResult, SceneBreakdownResult } from '../services/llm.service';

const router = Router();
const prisma = new PrismaClient();

// ─── Step 1: Story Direction ────────────────────────────────────────────────

// GET /:projectId/story-direction — 获取已保存的故事方向
router.get('/:projectId/story-direction', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const direction = await prisma.storyDirection.findUnique({
      where: { projectId },
    });
    res.json(direction);
  } catch (error) {
    next(error);
  }
});

// POST /:projectId/story-direction/generate — AI 生成故事方向
router.post('/:projectId/story-direction/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const { genre, targetAge, artStyle, colorPalette, additionalNotes } = req.body;

    // 验证项目存在
    await prisma.project.findUniqueOrThrow({ where: { id: projectId } });

    // 拼接额外参考信息
    const references = [
      colorPalette ? `色彩基调: ${colorPalette}` : '',
      additionalNotes || '',
    ].filter(Boolean).join('\n');

    // 调用 LLM API（返回结构化结果）
    const result: StoryDirectionResult = await llmService.generateStoryDirection({
      genre,
      targetAge,
      artStyle: artStyle || '默认',
      references: references || undefined,
    });

    // 构建 rawPrompt 用于记录
    const rawPrompt = `题材: ${genre}, 年龄段: ${targetAge}, 风格: ${artStyle || '默认'}, 色彩: ${colorPalette || '无'}, 备注: ${additionalNotes || '无'}`;

    // 将结构化结果序列化存储
    const aiResponse = JSON.stringify(result);

    // 自动保存到数据库 (upsert)
    await prisma.storyDirection.upsert({
      where: { projectId },
      create: {
        projectId,
        genre,
        targetAge,
        artStyle,
        colorPalette,
        additionalNotes,
        rawPrompt,
        aiResponse,
      },
      update: {
        genre,
        targetAge,
        artStyle,
        colorPalette,
        additionalNotes,
        rawPrompt,
        aiResponse,
      },
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// PUT /:projectId/story-direction — 保存/更新故事方向
router.put('/:projectId/story-direction', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const { genre, targetAge, artStyle, colorPalette, additionalNotes, aiResponse } = req.body;

    await prisma.project.findUniqueOrThrow({ where: { id: projectId } });

    const direction = await prisma.storyDirection.upsert({
      where: { projectId },
      create: {
        projectId,
        genre,
        targetAge,
        artStyle,
        colorPalette,
        additionalNotes,
        aiResponse,
      },
      update: {
        genre,
        targetAge,
        artStyle,
        colorPalette,
        additionalNotes,
        aiResponse,
      },
    });

    // 更新项目状态
    await prisma.project.update({
      where: { id: projectId },
      data: { status: 'IN_PROGRESS' },
    });

    res.json(direction);
  } catch (error) {
    next(error);
  }
});

// ─── Step 2: Story Outline ──────────────────────────────────────────────────

// GET /:projectId/story-outline — 获取已保存的故事大纲（含分集）
router.get('/:projectId/story-outline', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const outline = await prisma.storyOutline.findUnique({
      where: { projectId },
      include: {
        episodes: {
          orderBy: { episodeNumber: 'asc' },
        },
      },
    });
    res.json(outline);
  } catch (error) {
    next(error);
  }
});

// POST /:projectId/story-outline/generate — AI 生成故事大纲
router.post('/:projectId/story-outline/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const { title, synopsis, totalEpisodes } = req.body;
    const episodeCount = totalEpisodes || 1;

    // 获取步骤1的故事方向作为上下文
    const direction = await prisma.storyDirection.findUnique({
      where: { projectId },
    });

    const directionText = direction?.aiResponse
      || `题材: ${direction?.genre || '未指定'}, 年龄段: ${direction?.targetAge || '未指定'}, 风格: ${direction?.artStyle || '未指定'}`;

    // 如果用户提供了 title/synopsis，附加到方向信息中
    const enrichedDirection = [
      directionText,
      title ? `故事标题: ${title}` : '',
      synopsis ? `故事简介: ${synopsis}` : '',
    ].filter(Boolean).join('\n\n');

    // 调用 LLM API（返回结构化结果）
    const result: StoryOutlineResult = await llmService.generateStoryOutline({
      direction: enrichedDirection,
      episodeCount,
    });

    // 将结构化结果序列化存储
    const aiResponse = JSON.stringify(result);

    // 保存到数据库
    const outline = await prisma.storyOutline.upsert({
      where: { projectId },
      create: {
        projectId,
        title: result.title || title,
        synopsis: result.synopsis || synopsis,
        totalEpisodes: episodeCount,
        rawPrompt: enrichedDirection,
        aiResponse,
      },
      update: {
        title: result.title || title,
        synopsis: result.synopsis || synopsis,
        totalEpisodes: episodeCount,
        rawPrompt: enrichedDirection,
        aiResponse,
      },
    });

    // 直接使用结构化的分集数据
    const episodes = result.episodes;
    if (episodes.length > 0) {
      // 删除旧分集
      await prisma.episode.deleteMany({ where: { outlineId: outline.id } });
      // 批量创建新分集
      await prisma.episode.createMany({
        data: episodes.map((ep) => ({
          outlineId: outline.id,
          episodeNumber: ep.episodeNumber,
          title: ep.title,
          synopsis: ep.synopsis,
        })),
      });
    }

    res.json({ ...result, episodes });
  } catch (error) {
    next(error);
  }
});

// PUT /:projectId/story-outline — 保存/更新故事大纲
router.put('/:projectId/story-outline', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const { title, synopsis, totalEpisodes, aiResponse, episodes } = req.body;

    await prisma.project.findUniqueOrThrow({ where: { id: projectId } });

    const outline = await prisma.storyOutline.upsert({
      where: { projectId },
      create: {
        projectId,
        title,
        synopsis,
        totalEpisodes: totalEpisodes || 1,
        aiResponse,
      },
      update: {
        title,
        synopsis,
        totalEpisodes: totalEpisodes || 1,
        aiResponse,
      },
    });

    // 保存分集列表
    if (episodes && Array.isArray(episodes)) {
      await prisma.episode.deleteMany({ where: { outlineId: outline.id } });
      if (episodes.length > 0) {
        await prisma.episode.createMany({
          data: episodes.map((ep: { episodeNumber: number; title: string; synopsis: string }) => ({
            outlineId: outline.id,
            episodeNumber: ep.episodeNumber,
            title: ep.title,
            synopsis: ep.synopsis,
          })),
        });
      }
    }

    const result = await prisma.storyOutline.findUnique({
      where: { id: outline.id },
      include: { episodes: { orderBy: { episodeNumber: 'asc' } } },
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── Episodes (for Step 3 dropdown) ─────────────────────────────────────────

// GET /:projectId/episodes — 获取项目的所有分集
router.get('/:projectId/episodes', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;

    const outline = await prisma.storyOutline.findUnique({
      where: { projectId },
      include: {
        episodes: {
          orderBy: { episodeNumber: 'asc' },
        },
      },
    });

    res.json(outline?.episodes || []);
  } catch (error) {
    next(error);
  }
});

// ─── Step 3: Scene Breakdown (Storyboard) ───────────────────────────────────

// GET /:projectId/scenes — 获取项目的所有场景（可按 episodeId 过滤）
router.get('/:projectId/scenes', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const episodeId = req.query.episodeId as string | undefined;

    const where: Prisma.SceneWhereInput = { projectId };
    if (episodeId) where.episodeId = episodeId;

    const scenes = await prisma.scene.findMany({
      where,
      orderBy: { sceneNumber: 'asc' },
      include: {
        generatedImages: true,
        generatedVideos: true,
      },
    });

    res.json(scenes);
  } catch (error) {
    next(error);
  }
});

// POST /:projectId/scenes/generate — AI 生成分镜
router.post('/:projectId/scenes/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const { episodeId } = req.body;

    if (!episodeId) {
      res.status(400).json({ error: 'episodeId is required' });
      return;
    }

    // 获取集信息
    const episode = await prisma.episode.findUniqueOrThrow({
      where: { id: episodeId },
      include: { outline: true },
    });

    // 获取故事大纲上下文
    const outline = episode.outline;
    const outlineText = outline.aiResponse || `${outline.title || ''}\n${outline.synopsis || ''}`;
    const episodeSynopsis = `第 ${episode.episodeNumber} 集: ${episode.title || '未命名'}\n${episode.synopsis || ''}`;

    // 调用 LLM API（返回结构化结果）
    const result: SceneBreakdownResult = await llmService.generateSceneBreakdown({
      outline: outlineText,
      episodeSynopsis,
    });

    // 将结构化结果序列化存储
    const aiResponse = JSON.stringify(result);

    // 先删除该集的旧场景
    await prisma.scene.deleteMany({
      where: { projectId, episodeId },
    });

    // 直接使用结构化的场景数据
    const scenes = result.scenes;
    if (scenes.length > 0) {
      await prisma.scene.createMany({
        data: scenes.map((scene) => ({
          projectId,
          episodeId,
          sceneNumber: scene.sceneNumber,
          title: scene.title,
          description: scene.description,
          dialogues: scene.dialogues ? ([{ text: scene.dialogues }] as unknown as Prisma.InputJsonValue) : undefined,
          cameraAngle: scene.cameraAngle,
          duration: scene.duration,
          rawPrompt: episodeSynopsis,
          aiResponse,
        })),
      });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// PUT /:projectId/scenes — 批量保存/更新场景
router.put('/:projectId/scenes', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const { episodeId, scenes } = req.body;

    await prisma.project.findUniqueOrThrow({ where: { id: projectId } });

    if (scenes && Array.isArray(scenes)) {
      // 删除该集的旧场景
      const deleteWhere: Prisma.SceneWhereInput = { projectId };
      if (episodeId) deleteWhere.episodeId = episodeId;
      await prisma.scene.deleteMany({ where: deleteWhere });

      // 创建新场景
      if (scenes.length > 0) {
        await prisma.scene.createMany({
          data: scenes.map((scene: {
            sceneNumber: number;
            title: string;
            description: string;
            dialogues: string;
            cameraAngle: string;
            duration: number;
          }) => ({
            projectId,
            episodeId: episodeId || null,
            sceneNumber: scene.sceneNumber,
            title: scene.title,
            description: scene.description,
            dialogues: scene.dialogues ? (JSON.parse(JSON.stringify([{ text: scene.dialogues }])) as Prisma.InputJsonValue) : undefined,
            cameraAngle: scene.cameraAngle,
            duration: scene.duration,
          })),
        });
      }
    }

    // 返回保存后的场景
    const savedScenes = await prisma.scene.findMany({
      where: { projectId, ...(episodeId ? { episodeId } : {}) },
      orderBy: { sceneNumber: 'asc' },
    });

    res.json(savedScenes);
  } catch (error) {
    next(error);
  }
});

export default router;
