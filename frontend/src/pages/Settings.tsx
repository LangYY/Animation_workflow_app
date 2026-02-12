import { useEffect, useState } from 'react';
import { Card, Form, Input, Select, Button, Divider, Tag, Spin, Alert, message } from 'antd';
import { SaveOutlined, CheckCircleOutlined, CloseCircleOutlined } from '@ant-design/icons';
import api from '../services/api';

const LLM_PROVIDERS = [
  { label: 'Claude (Anthropic)', value: 'claude' },
  { label: 'DeepSeek', value: 'deepseek' },
  { label: 'Gemini (Google)', value: 'gemini' },
];

const CLAUDE_MODELS = [
  { label: 'Claude Opus 4.6（最强）', value: 'claude-opus-4-6' },
  { label: 'Claude Sonnet 4.5（推荐）', value: 'claude-sonnet-4-5-20250929' },
  { label: 'Claude Haiku 4.5（最快）', value: 'claude-haiku-4-5-20251001' },
];

const DEEPSEEK_MODELS = [
  { label: 'DeepSeek Chat（推荐）', value: 'deepseek-chat' },
  { label: 'DeepSeek Reasoner', value: 'deepseek-reasoner' },
];

const GEMINI_MODELS = [
  { label: 'Gemini 2.5 Pro（最强）', value: 'gemini-2.5-pro-preview-06-05' },
  { label: 'Gemini 2.5 Flash（推荐）', value: 'gemini-2.5-flash-preview-05-20' },
  { label: 'Gemini 2.0 Flash', value: 'gemini-2.0-flash' },
];

export default function Settings() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [provider, setProvider] = useState<string>('claude');
  const [configStatus, setConfigStatus] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/settings');
      form.setFieldsValue(data);
      setProvider(data.LLM_PROVIDER || 'claude');

      setConfigStatus({
        ANTHROPIC_API_KEY: !!data.ANTHROPIC_API_KEY && data.ANTHROPIC_API_KEY !== '',
        DEEPSEEK_API_KEY: !!data.DEEPSEEK_API_KEY && data.DEEPSEEK_API_KEY !== '',
        GEMINI_API_KEY: !!data.GEMINI_API_KEY && data.GEMINI_API_KEY !== '',
        NANOBANANA_API_KEY: !!data.NANOBANANA_API_KEY && data.NANOBANANA_API_KEY !== '',
        VEO_API_KEY: !!data.VEO_API_KEY && data.VEO_API_KEY !== '',
      });
    } catch {
      message.error('加载设置失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      await api.put('/settings', values);
      message.success('设置已保存');
      await loadSettings();
    } catch {
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleProviderChange = (value: string) => {
    setProvider(value);
    form.setFieldValue('LLM_PROVIDER', value);
  };

  const StatusTag = ({ configured }: { configured: boolean }) =>
    configured ? (
      <Tag icon={<CheckCircleOutlined />} color="success">已配置</Tag>
    ) : (
      <Tag icon={<CloseCircleOutlined />} color="default">未配置</Tag>
    );

  // 当前 provider 对应的 key 名
  const activeKeyField: Record<string, string> = {
    claude: 'ANTHROPIC_API_KEY',
    deepseek: 'DEEPSEEK_API_KEY',
    gemini: 'GEMINI_API_KEY',
  };
  const isActiveConfigured = configStatus[activeKeyField[provider]];

  if (loading) {
    return <Spin tip="加载设置..." style={{ display: 'block', marginTop: 100 }} />;
  }

  return (
    <div style={{ maxWidth: 700 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>系统设置</h2>
        <Button type="primary" icon={<SaveOutlined />} onClick={handleSave} loading={saving}>
          保存设置
        </Button>
      </div>

      <Form form={form} layout="vertical">

        {/* LLM Provider 选择 */}
        <Card title="AI 故事生成 — 选择服务商" style={{ marginBottom: 16 }}>
          <Form.Item name="LLM_PROVIDER" label="LLM 服务商" initialValue="claude">
            <Select options={LLM_PROVIDERS} onChange={handleProviderChange} />
          </Form.Item>

          {!isActiveConfigured && (
            <Alert
              type="warning"
              showIcon
              message={`当前选择的 ${LLM_PROVIDERS.find((p) => p.value === provider)?.label} 尚未配置 API Key，请在下方填写。`}
              style={{ marginBottom: 0 }}
            />
          )}
        </Card>

        {/* Claude / Anthropic */}
        <Card
          title={
            <span>
              Claude (Anthropic)
              <span style={{ marginLeft: 8 }}>
                <StatusTag configured={configStatus.ANTHROPIC_API_KEY} />
                {provider === 'claude' && <Tag color="blue">当前使用</Tag>}
              </span>
            </span>
          }
          style={{ marginBottom: 16 }}
        >
          <Form.Item
            name="ANTHROPIC_API_KEY"
            label="API Key"
            extra="在 console.anthropic.com 获取，以 sk-ant- 开头"
          >
            <Input.Password placeholder="sk-ant-api03-..." />
          </Form.Item>
          <Form.Item name="CLAUDE_MODEL" label="模型" extra="推荐 Sonnet 4.5，性价比最高">
            <Select options={CLAUDE_MODELS} placeholder="选择模型" allowClear />
          </Form.Item>
        </Card>

        {/* DeepSeek */}
        <Card
          title={
            <span>
              DeepSeek
              <span style={{ marginLeft: 8 }}>
                <StatusTag configured={configStatus.DEEPSEEK_API_KEY} />
                {provider === 'deepseek' && <Tag color="blue">当前使用</Tag>}
              </span>
            </span>
          }
          style={{ marginBottom: 16 }}
        >
          <Form.Item
            name="DEEPSEEK_API_KEY"
            label="API Key"
            extra="在 platform.deepseek.com 获取"
          >
            <Input.Password placeholder="sk-..." />
          </Form.Item>
          <Form.Item name="DEEPSEEK_MODEL" label="模型">
            <Select options={DEEPSEEK_MODELS} placeholder="选择模型" allowClear />
          </Form.Item>
          <Form.Item
            name="DEEPSEEK_BASE_URL"
            label="API 地址"
            extra="默认：https://api.deepseek.com"
          >
            <Input placeholder="https://api.deepseek.com" />
          </Form.Item>
        </Card>

        {/* Gemini */}
        <Card
          title={
            <span>
              Gemini (Google)
              <span style={{ marginLeft: 8 }}>
                <StatusTag configured={configStatus.GEMINI_API_KEY} />
                {provider === 'gemini' && <Tag color="blue">当前使用</Tag>}
              </span>
            </span>
          }
          style={{ marginBottom: 16 }}
        >
          <Form.Item
            name="GEMINI_API_KEY"
            label="API Key"
            extra="在 aistudio.google.com 获取"
          >
            <Input.Password placeholder="AIza..." />
          </Form.Item>
          <Form.Item name="GEMINI_MODEL" label="模型" extra="推荐 Gemini 2.5 Flash，速度和质量兼顾">
            <Select options={GEMINI_MODELS} placeholder="选择模型" allowClear />
          </Form.Item>
        </Card>

        <Divider>图片 / 视频生成</Divider>

        {/* NanoBanana */}
        <Card
          title={<span>NanoBanana（图片生成）<span style={{ marginLeft: 8 }}><StatusTag configured={configStatus.NANOBANANA_API_KEY} /></span></span>}
          style={{ marginBottom: 16 }}
        >
          <Form.Item name="NANOBANANA_API_KEY" label="API Key">
            <Input.Password placeholder="输入 NanoBanana API Key" />
          </Form.Item>
          <Form.Item name="NANOBANANA_API_URL" label="API 地址" extra="默认：https://api.nanobanana.com">
            <Input placeholder="https://api.nanobanana.com" />
          </Form.Item>
        </Card>

        {/* Veo */}
        <Card
          title={<span>Google Veo（视频生成）<span style={{ marginLeft: 8 }}><StatusTag configured={configStatus.VEO_API_KEY} /></span></span>}
          style={{ marginBottom: 16 }}
        >
          <Form.Item name="VEO_API_KEY" label="API Key">
            <Input.Password placeholder="输入 Veo API Key" />
          </Form.Item>
          <Form.Item name="VEO_API_URL" label="API 地址" extra="默认：https://api.veo.google.com">
            <Input placeholder="https://api.veo.google.com" />
          </Form.Item>
        </Card>

        <Divider />
        <div style={{ textAlign: 'right' }}>
          <Button type="primary" icon={<SaveOutlined />} onClick={handleSave} loading={saving} size="large">
            保存所有设置
          </Button>
        </div>
      </Form>
    </div>
  );
}
