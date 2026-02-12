import { useState } from 'react';
import { Card, Button, Input, Row, Col, Tag, Spin, Image, message } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';
import { useParams } from 'react-router-dom';
import StepLayout from '../components/StepLayout';
import { useSocket } from '../hooks/useSocket';
import api from '../services/api';
import type { GenerationStatus } from '../types';

interface VideoItem {
  sceneId: string;
  sceneNumber: number;
  title: string;
  imageUrl?: string;
  imageId?: string;
  prompt: string;
  videoUrl?: string;
  status: GenerationStatus | 'IDLE';
}

const STATUS_TAG: Record<string, { color: string; text: string }> = {
  IDLE: { color: 'default', text: '未生成' },
  PENDING: { color: 'processing', text: '排队中' },
  PROCESSING: { color: 'warning', text: '生成中' },
  COMPLETED: { color: 'success', text: '已完成' },
  FAILED: { color: 'error', text: '失败' },
};

export default function Step5_GenerateVideos() {
  const { projectId } = useParams<{ projectId: string }>();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const { on } = useSocket(projectId);

  on('video:status', (data: unknown) => {
    const { sceneId, status, videoUrl } = data as { sceneId: string; status: GenerationStatus; videoUrl?: string };
    setVideos((prev) =>
      prev.map((v) => (v.sceneId === sceneId ? { ...v, status, videoUrl: videoUrl ?? v.videoUrl } : v)),
    );
  });

  const updatePrompt = (sceneId: string, prompt: string) => {
    setVideos((prev) => prev.map((v) => (v.sceneId === sceneId ? { ...v, prompt } : v)));
  };

  const handleGenerate = async (item: VideoItem) => {
    try {
      setVideos((prev) =>
        prev.map((v) => (v.sceneId === item.sceneId ? { ...v, status: 'PENDING' } : v)),
      );
      const { data } = await api.post('/generation/video', {
        sceneId: item.sceneId,
        imageId: item.imageId,
        prompt: item.prompt,
      });
      setVideos((prev) =>
        prev.map((v) => (v.sceneId === item.sceneId ? { ...v, status: data.status } : v)),
      );
    } catch {
      message.error('生成请求失败');
      setVideos((prev) =>
        prev.map((v) => (v.sceneId === item.sceneId ? { ...v, status: 'IDLE' } : v)),
      );
    }
  };

  return (
    <StepLayout currentStep={5} projectId={projectId!}>
      <h3>步骤 5：生成视频</h3>

      {videos.length === 0 && (
        <p style={{ color: '#999', textAlign: 'center', marginTop: 32 }}>
          请先在步骤 4 中完成画面生成，场景将自动加载到此页面
        </p>
      )}

      <Row gutter={[16, 16]}>
        {videos.map((item) => {
          const tag = STATUS_TAG[item.status] || STATUS_TAG.IDLE;
          return (
            <Col key={item.sceneId} xs={24} md={12}>
              <Card
                title={`场景 ${item.sceneNumber}: ${item.title}`}
                extra={<Tag color={tag.color}>{tag.text}</Tag>}
              >
                <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
                  {/* Source image */}
                  <div style={{ width: 200, flexShrink: 0 }}>
                    {item.imageUrl ? (
                      <Image src={item.imageUrl} alt="源图" width={200} />
                    ) : (
                      <div style={{ width: 200, height: 120, background: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        无源图
                      </div>
                    )}
                  </div>
                  {/* Video preview */}
                  <div style={{ flex: 1 }}>
                    {item.videoUrl ? (
                      <video src={item.videoUrl} controls style={{ width: '100%', maxHeight: 200 }} />
                    ) : (
                      <div style={{ height: 120, background: '#f0f0f0', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 4 }}>
                        {item.status === 'PROCESSING' ? <Spin /> : <PlayCircleOutlined style={{ fontSize: 32, color: '#ccc' }} />}
                      </div>
                    )}
                  </div>
                </div>

                <Input.TextArea
                  value={item.prompt}
                  onChange={(e) => updatePrompt(item.sceneId, e.target.value)}
                  rows={2}
                  placeholder="视频生成 Prompt"
                  style={{ marginBottom: 8 }}
                />
                <Button
                  type="primary"
                  block
                  onClick={() => handleGenerate(item)}
                  loading={item.status === 'PENDING' || item.status === 'PROCESSING'}
                  disabled={!item.imageUrl}
                >
                  生成视频
                </Button>
              </Card>
            </Col>
          );
        })}
      </Row>
    </StepLayout>
  );
}
