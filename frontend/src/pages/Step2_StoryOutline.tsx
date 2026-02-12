import { useState, useEffect } from 'react';
import { Form, Input, InputNumber, Button, Card, List, Spin, message } from 'antd';
import { useParams } from 'react-router-dom';
import StepLayout from '../components/StepLayout';
import api from '../services/api';

interface EpisodeItem {
  episodeNumber: number;
  title: string;
  synopsis: string;
}

export default function Step2_StoryOutline() {
  const { projectId } = useParams<{ projectId: string }>();
  const [form] = Form.useForm();
  const [aiResponse, setAiResponse] = useState('');
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  // 加载已保存的故事大纲
  useEffect(() => {
    if (!projectId) return;
    api.get(`/projects/${projectId}/story-outline`).then(({ data }) => {
      if (data) {
        form.setFieldsValue({
          title: data.title,
          synopsis: data.synopsis,
          totalEpisodes: data.totalEpisodes,
        });
        if (data.aiResponse) setAiResponse(data.aiResponse);
        if (data.episodes?.length) {
          setEpisodes(data.episodes.map((ep: EpisodeItem & { id?: string }) => ({
            episodeNumber: ep.episodeNumber,
            title: ep.title || '',
            synopsis: ep.synopsis || '',
          })));
        }
      }
    }).catch(() => { /* ignore */ });
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGenerate = async () => {
    try {
      const values = await form.validateFields();
      setGenerating(true);
      const { data } = await api.post(`/projects/${projectId}/story-outline/generate`, values);
      setAiResponse(data.aiResponse || '');
      if (data.episodes) setEpisodes(data.episodes);
      message.success('大纲生成完成');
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
      await api.put(`/projects/${projectId}/story-outline`, {
        ...values,
        aiResponse,
        episodes,
      });
      message.success('保存成功');
    } catch {
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const addEpisode = () => {
    setEpisodes((prev) => [
      ...prev,
      { episodeNumber: prev.length + 1, title: '', synopsis: '' },
    ]);
  };

  const updateEpisode = (index: number, field: keyof EpisodeItem, value: string | number) => {
    setEpisodes((prev) => prev.map((ep, i) => (i === index ? { ...ep, [field]: value } : ep)));
  };

  const removeEpisode = (index: number) => {
    setEpisodes((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <StepLayout currentStep={2} projectId={projectId!}>
      <h3>步骤 2：故事大纲</h3>

      <Form form={form} layout="vertical" style={{ maxWidth: 600 }}>
        <Form.Item name="title" label="故事标题">
          <Input placeholder="输入故事标题" />
        </Form.Item>
        <Form.Item name="synopsis" label="故事简介">
          <Input.TextArea rows={3} placeholder="简要描述整体故事" />
        </Form.Item>
        <Form.Item name="totalEpisodes" label="集数" initialValue={1}>
          <InputNumber min={1} max={52} />
        </Form.Item>
      </Form>

      <div style={{ marginBottom: 16 }}>
        <Button type="primary" onClick={handleGenerate} loading={generating}>
          AI 生成故事大纲
        </Button>
        <Button style={{ marginLeft: 8 }} onClick={handleSave} loading={saving}>
          保存
        </Button>
      </div>

      {generating && <Spin tip="AI 正在生成大纲..." />}

      {aiResponse && (
        <Card title="AI 大纲建议" style={{ marginBottom: 16 }}>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{aiResponse}</pre>
        </Card>
      )}

      <Card
        title="分集列表"
        extra={<Button size="small" onClick={addEpisode}>添加一集</Button>}
      >
        {episodes.length === 0 ? (
          <p style={{ color: '#999' }}>暂无分集，可通过 AI 生成或手动添加</p>
        ) : (
          <List
            dataSource={episodes}
            renderItem={(ep, idx) => (
              <List.Item
                actions={[
                  <Button key="rm" danger size="small" onClick={() => removeEpisode(idx)}>
                    删除
                  </Button>,
                ]}
              >
                <div style={{ flex: 1 }}>
                  <Input
                    addonBefore={`第 ${ep.episodeNumber} 集`}
                    value={ep.title}
                    onChange={(e) => updateEpisode(idx, 'title', e.target.value)}
                    placeholder="集标题"
                    style={{ marginBottom: 4 }}
                  />
                  <Input.TextArea
                    value={ep.synopsis}
                    onChange={(e) => updateEpisode(idx, 'synopsis', e.target.value)}
                    placeholder="集简介"
                    rows={2}
                  />
                </div>
              </List.Item>
            )}
          />
        )}
      </Card>
    </StepLayout>
  );
}
