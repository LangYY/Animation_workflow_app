import Anthropic from '@anthropic-ai/sdk';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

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

class ClaudeService {
  /**
   * 动态获取 API Key：优先数据库配置，其次环境变量
   */
  private async getApiKey(): Promise<string> {
    const dbSetting = await prisma.appSetting.findUnique({
      where: { key: 'ANTHROPIC_API_KEY' },
    });
    return dbSetting?.value || process.env.ANTHROPIC_API_KEY || '';
  }

  /**
   * 动态获取模型：优先数据库配置，其次环境变量
   */
  private async getModel(): Promise<string> {
    const dbSetting = await prisma.appSetting.findUnique({
      where: { key: 'CLAUDE_MODEL' },
    });
    return dbSetting?.value || process.env.CLAUDE_MODEL || 'claude-sonnet-4-5-20250929';
  }

  /**
   * 创建一个使用最新配置的 Anthropic 客户端
   */
  private async createClient(): Promise<{ client: Anthropic; model: string }> {
    const apiKey = await this.getApiKey();
    if (!apiKey) {
      throw new Error('未配置 Anthropic API Key，请在设置页面配置');
    }
    const client = new Anthropic({ apiKey });
    const model = await this.getModel();
    return { client, model };
  }

  async generateStoryDirection(params: StoryDirectionParams): Promise<string> {
    const { client, model } = await this.createClient();
    const { genre, targetAge, artStyle, references } = params;

    const systemPrompt = `你是一位专业的儿童动画故事策划专家。你擅长为动画节目创作引人入胜、适龄的故事方向。你的回复应该富有创意、详细，并适合目标年龄段。注重积极主题、令人难忘的角色和教育价值，同时保持趣味性。请用中文回复。`;

    const userPrompt = `为以下儿童动画项目创作详细的故事方向：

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
8. 需要融入的教育/道德主题`;

    const response = await client.messages.create({
      model,
      max_tokens: 2048,
      messages: [{ role: 'user', content: userPrompt }],
      system: systemPrompt,
    });

    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock ? textBlock.text : '';
  }

  async generateStoryOutline(params: StoryOutlineParams): Promise<string> {
    const { client, model } = await this.createClient();
    const { direction, episodeCount } = params;

    const systemPrompt = `你是一位专业的儿童动画编剧。你擅长创建结构清晰的故事大纲和分集规划。每一集应该有独立的故事弧线，同时推进整体叙事。内容需要适龄、引人入胜且具有教育意义。请用中文回复。`;

    const userPrompt = `根据以下故事方向，创建包含 ${episodeCount} 集的详细故事大纲：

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
5. 季终集建议`;

    const response = await client.messages.create({
      model,
      max_tokens: 4096,
      messages: [{ role: 'user', content: userPrompt }],
      system: systemPrompt,
    });

    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock ? textBlock.text : '';
  }

  async generateSceneBreakdown(params: SceneBreakdownParams): Promise<string> {
    const { client, model } = await this.createClient();
    const { outline, episodeSynopsis } = params;

    const systemPrompt = `你是一位专业的儿童动画分镜师和导演。你擅长将剧集拆分为适合分镜制作的详细场景。每个场景应包含视觉描述、镜头角度、对白和时间安排。你的分镜应该便于动画制作。请用中文回复。

请严格按以下格式输出每个场景，方便系统解析：

场景 1：[标题]
描述：[视觉描述]
镜头：[镜头角度]
对白：[对白内容]
时长：[秒数]秒

场景 2：[标题]
...`;

    const userPrompt = `根据以下故事大纲和剧集简介，创建详细的分镜场景：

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
8. 预计时长（秒）`;

    const response = await client.messages.create({
      model,
      max_tokens: 4096,
      messages: [{ role: 'user', content: userPrompt }],
      system: systemPrompt,
    });

    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock ? textBlock.text : '';
  }
}

export const claudeService = new ClaudeService();
export default claudeService;
