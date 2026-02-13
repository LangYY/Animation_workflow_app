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

  // ─── Helper: 从 LLM 响应中提取 JSON ────────────────────────────────

  private extractJSON(text: string): unknown {
    // 尝试直接解析
    try { return JSON.parse(text); } catch { /* continue */ }

    // 提取 ```json ... ``` 代码块
    const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
    if (fenceMatch) {
      try { return JSON.parse(fenceMatch[1].trim()); } catch { /* continue */ }
    }

    // 提取第一个 { ... } 或 [ ... ]
    const braceMatch = text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (braceMatch) {
      try { return JSON.parse(braceMatch[1]); } catch { /* continue */ }
    }

    return null;
  }

  // ─── Business Methods ─────────────────────────────────────────────────

  async generateStoryDirection(params: StoryDirectionParams): Promise<StoryDirectionResult> {
    const { genre, targetAge, artStyle, references } = params;

    const raw = await this.chat([
      {
        role: 'system',
        content: `你是一位专业的儿童动画故事策划专家。请用中文回复。

你必须严格按以下 JSON 格式返回，不要包含任何 JSON 之外的文字：

{
  "theme": "整体主题和基调描述",
  "characters": [
    { "name": "角色名", "description": "角色描述" }
  ],
  "worldSetting": "场景/世界观设定",
  "corePremise": "核心冲突或冒险前提",
  "visualStyle": "视觉风格要点",
  "colorPalette": "色彩方案建议",
  "motifs": "反复出现的意象或符号",
  "educationalThemes": "教育/道德主题",
  "summary": "整合以上所有要素的完整故事方向描述（3-5段，供人阅读）"
}`,
      },
      {
        role: 'user',
        content: `为以下儿童动画项目创作详细的故事方向：

- 题材类型：${genre}
- 目标年龄段：${targetAge}
- 美术风格：${artStyle}
${references ? `- 参考信息：${references}` : ''}`,
      },
    ], 2048);

    const parsed = this.extractJSON(raw) as StoryDirectionResult | null;
    if (parsed && parsed.summary) return parsed;

    // 回退：把纯文本包装为结构化结果
    return {
      theme: '', characters: [], worldSetting: '', corePremise: '',
      visualStyle: '', colorPalette: '', motifs: '', educationalThemes: '',
      summary: raw,
    };
  }

  async generateStoryOutline(params: StoryOutlineParams): Promise<StoryOutlineResult> {
    const { direction, episodeCount } = params;

    const raw = await this.chat([
      {
        role: 'system',
        content: `你是一位专业的儿童动画编剧。请用中文回复。

你必须严格按以下 JSON 格式返回，不要包含任何 JSON 之外的文字：

{
  "title": "系列标题",
  "synopsis": "整体故事简介（2-3段）",
  "episodes": [
    {
      "episodeNumber": 1,
      "title": "本集标题",
      "synopsis": "本集剧情简介（3-5句）"
    }
  ],
  "storyArc": "各集之间的故事弧线发展说明",
  "summary": "整合以上所有要素的完整大纲描述（供人阅读）"
}

episodes 数组必须恰好包含 ${episodeCount} 个元素。`,
      },
      {
        role: 'user',
        content: `根据以下故事方向，创建包含 ${episodeCount} 集的详细故事大纲：

${direction}`,
      },
    ], 4096);

    const parsed = this.extractJSON(raw) as StoryOutlineResult | null;
    if (parsed && Array.isArray(parsed.episodes) && parsed.episodes.length > 0) return parsed;

    // 回退
    return {
      title: '', synopsis: '', storyArc: '', summary: raw,
      episodes: Array.from({ length: episodeCount }, (_, i) => ({
        episodeNumber: i + 1, title: `第 ${i + 1} 集`, synopsis: '（AI 输出格式异常，请手动编辑）',
      })),
    };
  }

  async generateSceneBreakdown(params: SceneBreakdownParams): Promise<SceneBreakdownResult> {
    const { outline, episodeSynopsis } = params;

    const raw = await this.chat([
      {
        role: 'system',
        content: `你是一位专业的儿童动画分镜师和导演。请用中文回复。

你必须严格按以下 JSON 格式返回，不要包含任何 JSON 之外的文字：

{
  "scenes": [
    {
      "sceneNumber": 1,
      "title": "场景标题",
      "description": "详细视觉描述（包含场景地点、出场角色、画面内容）",
      "cameraAngle": "镜头角度（全景/中景/近景/特写/俯拍/仰拍等）",
      "dialogues": "对白台词（格式：角色名：台词内容。多条用换行分隔）",
      "soundNotes": "音效或配乐提示",
      "duration": 5
    }
  ],
  "summary": "整体分镜概述（供人阅读）"
}

scenes 数组应包含 6-10 个场景。duration 为数字（秒）。`,
      },
      {
        role: 'user',
        content: `根据以下故事大纲和剧集简介，创建详细的分镜场景：

故事大纲：
${outline}

本集简介：
${episodeSynopsis}`,
      },
    ], 4096);

    const parsed = this.extractJSON(raw) as SceneBreakdownResult | null;
    if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) return parsed;

    // 回退
    return { scenes: [], summary: raw };
  }
}

// ─── Result Types ───────────────────────────────────────────────────────

export interface StoryDirectionResult {
  theme: string;
  characters: { name: string; description: string }[];
  worldSetting: string;
  corePremise: string;
  visualStyle: string;
  colorPalette: string;
  motifs: string;
  educationalThemes: string;
  summary: string;
}

export interface StoryOutlineResult {
  title: string;
  synopsis: string;
  episodes: { episodeNumber: number; title: string; synopsis: string }[];
  storyArc: string;
  summary: string;
}

export interface SceneBreakdownResult {
  scenes: {
    sceneNumber: number;
    title: string;
    description: string;
    cameraAngle: string;
    dialogues: string;
    soundNotes?: string;
    duration: number;
  }[];
  summary: string;
}

export const llmService = new LLMService();
export default llmService;
