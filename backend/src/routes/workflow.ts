import { Router, Request, Response, NextFunction } from 'express';
import { PrismaClient, Prisma } from '@prisma/client';
import { llmService } from '../services/llm.service';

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

    // 调用 Claude API
    const aiResponse = await llmService.generateStoryDirection({
      genre,
      targetAge,
      artStyle: artStyle || '默认',
      references: references || undefined,
    });

    // 构建 rawPrompt 用于记录
    const rawPrompt = `题材: ${genre}, 年龄段: ${targetAge}, 风格: ${artStyle || '默认'}, 色彩: ${colorPalette || '无'}, 备注: ${additionalNotes || '无'}`;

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

    res.json({ aiResponse });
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

    // 调用 Claude API
    const aiResponse = await llmService.generateStoryOutline({
      direction: enrichedDirection,
      episodeCount,
    });

    // 尝试从 AI 响应中解析分集信息
    const episodes = parseEpisodesFromAI(aiResponse, episodeCount);

    // 保存到数据库
    const outline = await prisma.storyOutline.upsert({
      where: { projectId },
      create: {
        projectId,
        title,
        synopsis,
        totalEpisodes: episodeCount,
        rawPrompt: enrichedDirection,
        aiResponse,
      },
      update: {
        title,
        synopsis,
        totalEpisodes: episodeCount,
        rawPrompt: enrichedDirection,
        aiResponse,
      },
    });

    // 保存解析出的分集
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

    res.json({ aiResponse, episodes });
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

    // 调用 Claude API 生成分镜
    const aiResponse = await llmService.generateSceneBreakdown({
      outline: outlineText,
      episodeSynopsis,
    });

    // 从 AI 响应中解析场景
    const scenes = parseScenesFromAI(aiResponse);

    // 保存到数据库
    // 先删除该集的旧场景
    await prisma.scene.deleteMany({
      where: { projectId, episodeId },
    });

    // 批量创建新场景
    if (scenes.length > 0) {
      await prisma.scene.createMany({
        data: scenes.map((scene) => ({
          projectId,
          episodeId,
          sceneNumber: scene.sceneNumber,
          title: scene.title,
          description: scene.description,
          dialogues: scene.dialogues ? (JSON.parse(JSON.stringify([{ text: scene.dialogues }])) as Prisma.InputJsonValue) : undefined,
          cameraAngle: scene.cameraAngle,
          duration: scene.duration,
          rawPrompt: episodeSynopsis,
          aiResponse,
        })),
      });
    }

    res.json({ aiResponse, scenes });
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

// ─── AI Response Parsers ────────────────────────────────────────────────────

/**
 * 从 AI 响应中解析分集信息。
 * 尝试匹配 "第X集" 或 "Episode X" 模式。
 */
function parseEpisodesFromAI(
  aiResponse: string,
  expectedCount: number,
): { episodeNumber: number; title: string; synopsis: string }[] {
  const episodes: { episodeNumber: number; title: string; synopsis: string }[] = [];

  // 尝试匹配多种格式
  const patterns = [
    /(?:第\s*(\d+)\s*集|Episode\s*(\d+))[：:\s]*[《""]?([^》"""\n]+)[》"""]?[\s\n]*([\s\S]*?)(?=(?:第\s*\d+\s*集|Episode\s*\d+|\n#{1,3}\s|$))/gi,
    /(\d+)\.\s*[《""]?([^》"""\n]+)[》"""]?\s*\n([\s\S]*?)(?=\d+\.\s|$)/g,
  ];

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(aiResponse)) !== null) {
      const epNum = parseInt(match[1] || match[2], 10);
      if (isNaN(epNum)) continue;

      // 根据匹配组位置提取
      let title: string;
      let synopsis: string;
      if (match[4] !== undefined) {
        // 第一个模式
        title = match[3]?.trim() || `第 ${epNum} 集`;
        synopsis = match[4]?.trim().split('\n').slice(0, 5).join('\n') || '';
      } else {
        // 第二个模式
        title = match[2]?.trim() || `第 ${epNum} 集`;
        synopsis = match[3]?.trim().split('\n').slice(0, 5).join('\n') || '';
      }

      episodes.push({ episodeNumber: epNum, title, synopsis });
    }

    if (episodes.length > 0) break;
  }

  // 如果解析失败，生成默认分集
  if (episodes.length === 0) {
    for (let i = 1; i <= expectedCount; i++) {
      episodes.push({
        episodeNumber: i,
        title: `第 ${i} 集`,
        synopsis: '（请根据 AI 建议编辑）',
      });
    }
  }

  return episodes;
}

/**
 * 从 AI 响应中解析场景信息。
 */
function parseScenesFromAI(
  aiResponse: string,
): { sceneNumber: number; title: string; description: string; dialogues: string; cameraAngle: string; duration: number }[] {
  const scenes: { sceneNumber: number; title: string; description: string; dialogues: string; cameraAngle: string; duration: number }[] = [];

  // 尝试匹配 "场景X" 或 "Scene X" 模式
  const pattern = /(?:场景\s*(\d+)|Scene\s*(\d+))[：:\s]*([^\n]*)\n([\s\S]*?)(?=(?:场景\s*\d+|Scene\s*\d+|$))/gi;

  let match;
  while ((match = pattern.exec(aiResponse)) !== null) {
    const sceneNum = parseInt(match[1] || match[2], 10);
    if (isNaN(sceneNum)) continue;

    const title = match[3]?.trim() || `场景 ${sceneNum}`;
    const body = match[4]?.trim() || '';

    // 从 body 中提取字段
    const description = extractField(body, ['描述', '视觉描述', 'Description', 'Visual']) || body.split('\n').slice(0, 3).join('\n');
    const dialogues = extractField(body, ['对白', '台词', 'Dialogue', 'Dialog']) || '';
    const cameraAngle = extractField(body, ['镜头', '机位', 'Camera', 'Shot']) || '中景';
    const durationStr = extractField(body, ['时长', '持续', 'Duration', 'Time']);
    const duration = durationStr ? (parseFloat(durationStr.replace(/[^\d.]/g, '')) || 5) : 5;

    scenes.push({ sceneNumber: sceneNum, title, description, dialogues, cameraAngle, duration });
  }

  // 如果模式匹配失败，尝试数字列表
  if (scenes.length === 0) {
    const listPattern = /(\d+)[.)]\s*([^\n]+)\n([\s\S]*?)(?=\d+[.)]\s|$)/g;
    while ((match = listPattern.exec(aiResponse)) !== null) {
      const num = parseInt(match[1], 10);
      if (isNaN(num) || num > 30) continue;
      scenes.push({
        sceneNumber: num,
        title: match[2]?.trim() || `场景 ${num}`,
        description: match[3]?.trim().split('\n').slice(0, 5).join('\n') || '',
        dialogues: '',
        cameraAngle: '中景',
        duration: 5,
      });
    }
  }

  return scenes;
}

/**
 * 从文本块中提取特定字段值。
 */
function extractField(text: string, keywords: string[]): string | null {
  for (const kw of keywords) {
    const regex = new RegExp(`${kw}[：:\\s]\\s*([^\\n]+(?:\\n(?![\\S]+[：:]).*)*)`,'i');
    const m = text.match(regex);
    if (m) return m[1].trim();
  }
  return null;
}

export default router;
