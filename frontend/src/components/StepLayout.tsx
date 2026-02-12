import React from 'react';
import { Steps, Button, Breadcrumb, Space } from 'antd';
import { useNavigate } from 'react-router-dom';

const STEP_ITEMS = [
  { title: '故事方向' },
  { title: '故事大纲' },
  { title: '分镜脚本' },
  { title: '生成画面' },
  { title: '生成视频' },
  { title: '导出' },
];

interface StepLayoutProps {
  currentStep: number; // 1-6
  projectId: string;
  projectName?: string;
  children: React.ReactNode;
}

export default function StepLayout({
  currentStep,
  projectId,
  projectName,
  children,
}: StepLayoutProps) {
  const navigate = useNavigate();
  const stepIndex = currentStep - 1;

  const goToStep = (step: number) => {
    navigate(`/project/${projectId}/step${step}`);
  };

  return (
    <div>
      <Breadcrumb
        style={{ marginBottom: 16 }}
        items={[
          { title: <a onClick={() => navigate('/')}>项目列表</a> },
          { title: projectName || projectId },
          { title: STEP_ITEMS[stepIndex]?.title },
        ]}
      />

      <Steps
        current={stepIndex}
        items={STEP_ITEMS}
        onChange={(idx) => goToStep(idx + 1)}
        style={{ marginBottom: 24 }}
      />

      <div style={{ minHeight: 400 }}>{children}</div>

      <div style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between' }}>
        <Space>
          {currentStep > 1 && (
            <Button onClick={() => goToStep(currentStep - 1)}>上一步</Button>
          )}
        </Space>
        <Space>
          {currentStep < 6 && (
            <Button type="primary" onClick={() => goToStep(currentStep + 1)}>
              下一步
            </Button>
          )}
        </Space>
      </div>
    </div>
  );
}
