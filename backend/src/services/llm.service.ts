import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ─── Types ──────────────────────────────────────────────────────────────────

type LLMProvider = 'claude' | 'deepseek' | 'gemini';

interface LLMConfig {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

// ─── Provider defaults ──────────────────────────────────────────────────────

const PROVIDER_DEFAULTS: Record<LLMProvider, { model: string; baseUrl?: string }> = {
  claude: { model: 'claude-sonnet-4-5-20250929' },
  deepseek: { model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com' },
  gemini: { model: 'gemini-2.0-flash' },
};

// ─── Prompts ────────────────────────────────────────────────────────────────

interface StoryDirectionParams {
  genre: string;
  targetAge: string;
  artStyle: string;
  references?: string;
}

interface StoryOutlineParams {
  direction: string;
  episodeCount: number;
}

interface SceneBreakdownParams {
  outline: string;
  episodeSynopsis: string;
}

// ─── Service ────────────────────────────────────────────────────────────────

class LLMService {
  /**
   * 从数据库读取当前 LLM 配置
   */
  private async getConfig(): Promise<LLMConfig> {
    const settings = await prisma.appSetting.findMany({
      where: {
        key: {
          in: [
            'LLM_PROVIDER',
            'ANTHROPIC_API_KEY', 'CLAUDE_MODEL',
            'DEEPSEEK_API_KEY', 'DEEPSEEK_MODEL', 'DEEPSEEK_BASE_URL',
            'GEMINI_API_KEY', 'GEMINI_MODEL',
          ],
        },
      },
    });

    const get = (key: string) => settings.find((s) => s.key === key)?.value || '';

    const provider = (get('LLM_PROVIDER') || 'claude') as LLMProvider;
    const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.claude;

    let apiKey: string;
    let model: string;
    let baseUrl: string | undefined;

    switch (provider) {
      case 'deepseek':
        apiKey = get('DEEPSEEK_API_KEY') || process.env.DEEPSEEK_API_KEY || '';
        model = get('DEEPSEEK_MODEL') || process.env.DEEPSEEK_MODEL || defaults.model;
        baseUrl = get('DEEPSEEK_BASE_URL') || process.env.DEEPSEEK_BASE_URL || defaults.baseUrl;
        break;
      case 'gemini':
        apiKey = get('GEMINI_API_KEY') || process.env.GEMINI_API_KEY || '';
        model = get('GEMINI_MODEL') || process.env.GEMINI_MODEL || defaults.model;
        break;
      default: // claude
        apiKey = get('ANTHROPIC_API_KEY') || process.env.ANTHROPIC_API_KEY || '';
        model = get('CLAUDE_MODEL') || process.env.CLAUDE_MODEL || defaults.model;
        break;
    }

    if (!apiKey) {
      const names: Record<LLMProvider, string> = {
        claude: 'Anthropic',
        deepseek: 'DeepSeek',
        gemini: 'Google Gemini',
      };
      throw new Error(`未配置 ${names[provider]} API Key，请在系统设置中配置`);
    }

    return { provider, apiKey, model, baseUrl };
  }

  /**
   * 统一调用入口
   */
  private async chat(messages: ChatMessage[], maxTokens = 2048): Promise<string> {
    const config = await this.getConfig();

    switch (config.provider) {
      case 'claude':
        return this.chatClaude(config, messages, maxTokens);
      case 'deepseek':
        return this.chatDeepSeek(config, messages, maxTokens);
      case 'gemini':
        return this.chatGemini(config, messages, maxTokens);
      default:
        throw new Error(`不支持的 LLM 提供商: ${config.provider}`);
    }
  }

  // ─── Claude ─────────────────────────────────────────────────────────────

  private async chatClaude(config: LLMConfig, messages: ChatMessage[], maxTokens: number): Promise<string> {
    const client = new Anthropic({ apiKey: config.apiKey });

    const systemMsg = messages.find((m) => m.role === 'system');
    const userMsgs = messages.filter((m) => m.role === 'user');

    const response = await client.messages.create({
      model: config.model,
      max_tokens: maxTokens,
      system: systemMsg?.content || '',
      messages: userMsgs.map((m) => ({ role: 'user' as const, content: m.content })),
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    return textBlock ? textBlock.text : '';
  }

  // ─── DeepSeek (OpenAI-compatible) ───────────────────────────────────────

  private async chatDeepSeek(config: LLMConfig, messages: ChatMessage[], maxTokens: number): Promise<string> {
    const client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl || 'https://api.deepseek.com',
    });

    const response = await client.chat.completions.create({
      model: config.model,
      max_tokens: maxTokens,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });

    return response.choices[0]?.message?.content || '';
  }

  // ─── Gemini ─────────────────────────────────────────────────────────────

  private async chatGemini(config: LLMConfig, messages: ChatMessage[], maxTokens: number): Promise<string> {
    const genAI = new GoogleGenerativeAI(config.apiKey);
    const model = genAI.getGenerativeModel({
      model: config.model,
      generationConfig: { maxOutputTokens: maxTokens },
    });

    // Gemini 把 system prompt 和 user prompt 合并
    const systemMsg = messages.find((m) => m.role === 'system');
    const userMsgs = messages.filter((m) => m.role === 'user');
    const fullPrompt = [
      systemMsg ? `[System Instructions]\n${systemMsg.content}\n\n` : '',
      ...userMsgs.map((m) => m.content),
    ].join('\n');

    const result = await model.generateContent(fullPrompt);
    return result.response.text();
  }

  // ─── Business Methods ─────────────────────────────────────────────────

  async generateStoryDirection(params: StoryDirectionParams): Promise<string> {
    const { genre, targetAge, artStyle, references } = params;

    return this.chat([
      {
        role: 'system',
        content: '你是一位专业的儿童动画故事策划专家。你擅长为动画节目创作引人入胜、适龄的故事方向。你的回复应该富有创意、详细，并适合目标年龄段。注重积极主题、令人难忘的角色和教育价值，同时保持趣味性。请用中文回复。',
      },
      {
        role: 'user',
        content: `为以下儿童动画项目创作详细的故事方向：

- 题材类型：${genre}
- 目标年龄段：${targetAge}
- 美术风格：${artStyle}
${references ? `- 参考信息：${references}` : ''}

请提供：
1. 整体主题和基调
2. 主要角色设定（3-5个角色，附简要描述）
3. 场景/世界观设定
4. 核心冲突或冒险前提
5. 与美术风格匹配的视觉风格要点
6. 色彩方案建议
7. 反复出现的意象或符号
8. 需要融入的教育/道德主题`,
      },
    ], 2048);
  }

  async generateStoryOutline(params: StoryOutlineParams): Promise<string> {
    const { direction, episodeCount } = params;

    return this.chat([
      {
        role: 'system',
        content: '你是一位专业的儿童动画编剧。你擅长创建结构清晰的故事大纲和分集规划。每一集应该有独立的故事弧线，同时推进整体叙事。内容需要适龄、引人入胜且具有教育意义。请用中文回复。',
      },
      {
        role: 'user',
        content: `根据以下故事方向，创建包含 ${episodeCount} 集的详细故事大纲：

故事方向：
${direction}

请提供：
1. 系列标题
2. 整体简介（2-3段）
3. 每一集：
   - 集号和标题
   - 剧情简介（3-5句）
   - 关键场景或时刻
   - 角色成长要点
   - 教育/道德主题
4. 各集之间的故事弧线发展
5. 季终集建议`,
      },
    ], 4096);
  }

  async generateSceneBreakdown(params: SceneBreakdownParams): Promise<string> {
    const { outline, episodeSynopsis } = params;

    return this.chat([
      {
        role: 'system',
        content: `你是一位专业的儿童动画分镜师和导演。你擅长将剧集拆分为适合分镜制作的详细场景。每个场景应包含视觉描述、镜头角度、对白和时间安排。你的分镜应该便于动画制作。请用中文回复。

请严格按以下格式输出每个场景，方便系统解析：

场景 1：[标题]
描述：[视觉描述]
镜头：[镜头角度]
对白：[对白内容]
时长：[秒数]秒

场景 2：[标题]
...`,
      },
      {
        role: 'user',
        content: `根据以下故事大纲和剧集简介，创建详细的分镜场景：

故事大纲：
${outline}

本集简介：
${episodeSynopsis}

请为本集创建 6-10 个场景，每个场景包含：
1. 场景编号和标题
2. 场景/地点描述
3. 出场角色
4. 详细视觉描述
5. 镜头角度（全景、中景、近景、特写等）
6. 对白台词（标注角色名）
7. 音效或配乐提示
8. 预计时长（秒）`,
      },
    ], 4096);
  }
}

export const llmService = new LLMService();
export default llmService;
