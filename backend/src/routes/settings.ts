import { Router, Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// 允许配置的 key 白名单
const ALLOWED_KEYS = [
  'LLM_PROVIDER',
  'ANTHROPIC_API_KEY',
  'CLAUDE_MODEL',
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_MODEL',
  'DEEPSEEK_BASE_URL',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'NANOBANANA_API_KEY',
  'NANOBANANA_API_URL',
  'VEO_API_KEY',
  'VEO_API_URL',
];

// GET / — 获取所有设置（API Key 脱敏返回）
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await prisma.appSetting.findMany();

    const result: Record<string, string> = {};
    for (const s of settings) {
      // API Key 只返回是否已配置 + 末尾4位
      if (s.key.includes('API_KEY') && s.value) {
        result[s.key] = s.value.length > 4
          ? '*'.repeat(s.value.length - 4) + s.value.slice(-4)
          : '****';
      } else {
        result[s.key] = s.value;
      }
    }

    // 补充未配置的 key，标记为空
    for (const key of ALLOWED_KEYS) {
      if (!(key in result)) {
        result[key] = '';
      }
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// PUT / — 批量更新设置
router.put('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updates: Record<string, string> = req.body;

    for (const [key, value] of Object.entries(updates)) {
      if (!ALLOWED_KEYS.includes(key)) continue;

      // 如果值是脱敏的（含 *），跳过不更新
      if (typeof value === 'string' && value.includes('*')) continue;

      // 空字符串则删除
      if (!value) {
        await prisma.appSetting.deleteMany({ where: { key } });
        continue;
      }

      await prisma.appSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    }

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// GET /raw/:key — 内部使用，获取原始值（不脱敏）
// 仅供后端服务间调用
router.get('/raw/:key', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const key = req.params.key as string;
    const setting = await prisma.appSetting.findUnique({ where: { key } });
    res.json({ value: setting?.value || null });
  } catch (error) {
    next(error);
  }
});

export default router;
