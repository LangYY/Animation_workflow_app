import { useState, useEffect } from 'react';
import { Button, Card, Input, InputNumber, Select, Spin, message, Space } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useParams } from 'react-router-dom';
import StepLayout from '../components/StepLayout';
import api from '../services/api';

interface SceneItem {
  sceneNumber: number;
  title: string;
  description: string;
  dialogues: string;
  cameraAngle: string;
  duration: number;
}

interface EpisodeOption {
  id: string;
  episodeNumber: number;
  title: string;
}

export default function Step3_Storyboard() {
  const { projectId } = useParams<{ projectId: string }>();
  const [episodeOptions, setEpisodeOptions] = useState<EpisodeOption[]>([]);
  const [selectedEpisode, setSelectedEpisode] = useState<string | undefined>();
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  // 加载分集列表
  useEffect(() => {
    if (!projectId) return;
    api.get(`/projects/${projectId}/episodes`).then(({ data }) => {
      setEpisodeOptions(data || []);
      if (data?.length > 0 && !selectedEpisode) {
        setSelectedEpisode(data[0].id);
      }
    }).catch(() => { /* ignore */ });
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGenerate = async () => {
    if (!selectedEpisode) {
      message.warning('请先选择一集');
      return;
    }
    try {
      setGenerating(true);
      const { data } = await api.post(`/projects/${projectId}/scenes/generate`, {
        episodeId: selectedEpisode,
      });
      if (data.scenes) setScenes(data.scenes);
      message.success('分镜生成完成');
    } catch {
      message.error('生成失败');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await api.put(`/projects/${projectId}/scenes`, {
        episodeId: selectedEpisode,
        scenes,
      });
      message.success('保存成功');
    } catch {
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const addScene = () => {
    setScenes((prev) => [
      ...prev,
      {
        sceneNumber: prev.length + 1,
        title: '',
        description: '',
        dialogues: '',
        cameraAngle: '正面中景',
        duration: 5,
      },
    ]);
  };

  const updateScene = (index: number, field: keyof SceneItem, value: string | number) => {
    setScenes((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));
  };

  const removeScene = (index: number) => {
    setScenes((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <StepLayout currentStep={3} projectId={projectId!}>
      <h3>步骤 3：分镜脚本</h3>

      <div style={{ marginBottom: 16, display: 'flex', gap: 8 }}>
        <Select
          placeholder="选择集数"
          style={{ width: 200 }}
          value={selectedEpisode}
          onChange={setSelectedEpisode}
          options={episodeOptions.map((ep) => ({
            label: `第 ${ep.episodeNumber} 集: ${ep.title || '未命名'}`,
            value: ep.id,
          }))}
        />
        <Button type="primary" onClick={handleGenerate} loading={generating}>
          AI 生成分镜
        </Button>
        <Button onClick={handleSave} loading={saving}>
          保存
        </Button>
        <Button icon={<PlusOutlined />} onClick={addScene}>
          手动添加
        </Button>
      </div>

      {generating && <Spin tip="AI 正在生成分镜..." />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {scenes.map((scene, idx) => (
          <Card
            key={idx}
            title={`场景 ${scene.sceneNumber}`}
            extra={
              <Button danger icon={<DeleteOutlined />} size="small" onClick={() => removeScene(idx)} />
            }
          >
            <Space direction="vertical" style={{ width: '100%' }}>
              <Input
                addonBefore="标题"
                value={scene.title}
                onChange={(e) => updateScene(idx, 'title', e.target.value)}
              />
              <Input.TextArea
                placeholder="场景描述"
                value={scene.description}
                onChange={(e) => updateScene(idx, 'description', e.target.value)}
                rows={3}
              />
              <Input.TextArea
                placeholder="对白内容"
                value={scene.dialogues}
                onChange={(e) => updateScene(idx, 'dialogues', e.target.value)}
                rows={2}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <Input
                  addonBefore="镜头"
                  value={scene.cameraAngle}
                  onChange={(e) => updateScene(idx, 'cameraAngle', e.target.value)}
                  style={{ flex: 1 }}
                />
                <InputNumber
                  addonBefore="时长(秒)"
                  value={scene.duration}
                  onChange={(v) => updateScene(idx, 'duration', v ?? 5)}
                  min={1}
                  max={60}
                />
              </div>
            </Space>
          </Card>
        ))}
      </div>

      {scenes.length === 0 && !generating && (
        <p style={{ color: '#999', textAlign: 'center', marginTop: 32 }}>
          选择集数后，点击"AI 生成分镜"或手动添加场景
        </p>
      )}
    </StepLayout>
  );
}
