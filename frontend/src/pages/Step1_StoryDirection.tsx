import { useState, useEffect } from 'react';
import { Form, Input, Select, Button, Card, Spin, message } from 'antd';
import { useParams } from 'react-router-dom';
import StepLayout from '../components/StepLayout';
import api from '../services/api';

const GENRES = ['冒险', '奇幻', '科幻', '日常', '教育', '搞笑', '音乐'];
const AGE_RANGES = ['3-5岁', '5-7岁', '7-9岁', '9-12岁'];

export default function Step1_StoryDirection() {
  const { projectId } = useParams<{ projectId: string }>();
  const [form] = Form.useForm();
  const [aiResponse, setAiResponse] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  // 加载已保存的故事方向
  useEffect(() => {
    if (!projectId) return;
    api.get(`/projects/${projectId}/story-direction`).then(({ data }) => {
      if (data) {
        form.setFieldsValue({
          genre: data.genre,
          targetAge: data.targetAge,
          artStyle: data.artStyle,
          colorPalette: data.colorPalette,
          additionalNotes: data.additionalNotes,
        });
        if (data.aiResponse) setAiResponse(data.aiResponse);
      }
    }).catch(() => { /* ignore */ });
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGenerate = async () => {
    try {
      const values = await form.validateFields();
      setGenerating(true);
      const { data } = await api.post(`/projects/${projectId}/story-direction/generate`, values);
      setAiResponse(data.aiResponse || '');
      message.success('AI 生成完成');
    } catch {
      message.error('生成失败');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      await api.put(`/projects/${projectId}/story-direction`, {
        ...values,
        aiResponse,
      });
      message.success('保存成功');
    } catch {
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepLayout currentStep={1} projectId={projectId!}>
      <h3>步骤 1：故事方向</h3>

      <Form form={form} layout="vertical" style={{ maxWidth: 600 }}>
        <Form.Item name="genre" label="题材类型" rules={[{ required: true }]}>
          <Select placeholder="选择题材" options={GENRES.map((g) => ({ label: g, value: g }))} />
        </Form.Item>
        <Form.Item name="targetAge" label="目标年龄段" rules={[{ required: true }]}>
          <Select placeholder="选择年龄段" options={AGE_RANGES.map((a) => ({ label: a, value: a }))} />
        </Form.Item>
        <Form.Item name="artStyle" label="美术风格">
          <Input placeholder="例如：水彩风、赛博朋克、手绘线条" />
        </Form.Item>
        <Form.Item name="colorPalette" label="色彩基调">
          <Input placeholder="例如：明亮温暖、柔和粉彩" />
        </Form.Item>
        <Form.Item name="additionalNotes" label="补充说明">
          <Input.TextArea rows={3} placeholder="其他需要 AI 参考的信息" />
        </Form.Item>
      </Form>

      <div style={{ marginBottom: 16 }}>
        <Button type="primary" onClick={handleGenerate} loading={generating}>
          AI 生成故事方向
        </Button>
        <Button style={{ marginLeft: 8 }} onClick={handleSave} loading={saving} disabled={!aiResponse}>
          保存
        </Button>
      </div>

      {generating && <Spin tip="AI 正在思考..." />}

      {aiResponse && (
        <Card title="AI 故事方向建议" style={{ marginTop: 16 }}>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{aiResponse}</pre>
        </Card>
      )}
    </StepLayout>
  );
}
