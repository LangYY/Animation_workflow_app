import { useState } from 'react';
import { Card, Button, Input, Row, Col, Tag, Spin, Image, message } from 'antd';
import { useParams } from 'react-router-dom';
import StepLayout from '../components/StepLayout';
import { useSocket } from '../hooks/useSocket';
import api from '../services/api';
import type { GenerationStatus } from '../types';

interface FrameItem {
  sceneId: string;
  sceneNumber: number;
  title: string;
  prompt: string;
  imageUrl?: string;
  status: GenerationStatus | 'IDLE';
  generatedImageId?: string;
}

const STATUS_TAG: Record<string, { color: string; text: string }> = {
  IDLE: { color: 'default', text: '未生成' },
  PENDING: { color: 'processing', text: '排队中' },
  PROCESSING: { color: 'warning', text: '生成中' },
  COMPLETED: { color: 'success', text: '已完成' },
  FAILED: { color: 'error', text: '失败' },
};

export default function Step4_GenerateFrames() {
  const { projectId } = useParams<{ projectId: string }>();
  const [frames, setFrames] = useState<FrameItem[]>([]);
  const { on } = useSocket(projectId);

  // Listen for real-time status updates
  on('image:status', (data: unknown) => {
    const { sceneId, status, imageUrl } = data as { sceneId: string; status: GenerationStatus; imageUrl?: string };
    setFrames((prev) =>
      prev.map((f) => (f.sceneId === sceneId ? { ...f, status, imageUrl: imageUrl ?? f.imageUrl } : f)),
    );
  });

  const updatePrompt = (sceneId: string, prompt: string) => {
    setFrames((prev) => prev.map((f) => (f.sceneId === sceneId ? { ...f, prompt } : f)));
  };

  const handleGenerate = async (frame: FrameItem) => {
    try {
      setFrames((prev) =>
        prev.map((f) => (f.sceneId === frame.sceneId ? { ...f, status: 'PENDING' } : f)),
      );
      const { data } = await api.post('/generation/image', {
        sceneId: frame.sceneId,
        prompt: frame.prompt,
      });
      setFrames((prev) =>
        prev.map((f) =>
          f.sceneId === frame.sceneId ? { ...f, generatedImageId: data.id, status: data.status } : f,
        ),
      );
    } catch {
      message.error('生成请求失败');
      setFrames((prev) =>
        prev.map((f) => (f.sceneId === frame.sceneId ? { ...f, status: 'IDLE' } : f)),
      );
    }
  };

  return (
    <StepLayout currentStep={4} projectId={projectId!}>
      <h3>步骤 4：生成画面</h3>

      {frames.length === 0 && (
        <p style={{ color: '#999', textAlign: 'center', marginTop: 32 }}>
          请先在步骤 3 中完成分镜脚本，场景将自动加载到此页面
        </p>
      )}

      <Row gutter={[16, 16]}>
        {frames.map((frame) => {
          const tag = STATUS_TAG[frame.status] || STATUS_TAG.IDLE;
          return (
            <Col key={frame.sceneId} xs={24} md={12} lg={8}>
              <Card
                title={`场景 ${frame.sceneNumber}: ${frame.title}`}
                extra={<Tag color={tag.color}>{tag.text}</Tag>}
              >
                {frame.imageUrl ? (
                  <Image src={frame.imageUrl} alt={frame.title} style={{ marginBottom: 8 }} />
                ) : (
                  <div
                    style={{
                      height: 160,
                      background: '#f5f5f5',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 8,
                      borderRadius: 4,
                    }}
                  >
                    {frame.status === 'PROCESSING' ? <Spin /> : '暂无图片'}
                  </div>
                )}
                <Input.TextArea
                  value={frame.prompt}
                  onChange={(e) => updatePrompt(frame.sceneId, e.target.value)}
                  rows={3}
                  placeholder="输入图片生成 Prompt（支持 {{asset:名称}} 引用素材）"
                  style={{ marginBottom: 8 }}
                />
                <Button
                  type="primary"
                  block
                  onClick={() => handleGenerate(frame)}
                  loading={frame.status === 'PENDING' || frame.status === 'PROCESSING'}
                >
                  生成图片
                </Button>
              </Card>
            </Col>
          );
        })}
      </Row>
    </StepLayout>
  );
}
