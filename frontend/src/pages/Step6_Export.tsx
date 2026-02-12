import { useState } from 'react';
import { Card, Button, Radio, Select, Tag, Progress, message } from 'antd';
import { DownloadOutlined, FilePdfOutlined, VideoCameraOutlined, FileZipOutlined } from '@ant-design/icons';
import { useParams } from 'react-router-dom';
import StepLayout from '../components/StepLayout';
import { useSocket } from '../hooks/useSocket';
import api from '../services/api';
import type { ExportType, GenerationStatus } from '../types';

const EXPORT_OPTIONS: { label: string; value: ExportType; icon: React.ReactNode }[] = [
  { label: 'PDF 分镜稿', value: 'PDF', icon: <FilePdfOutlined /> },
  { label: '视频合集', value: 'VIDEO', icon: <VideoCameraOutlined /> },
  { label: '完整打包', value: 'ARCHIVE', icon: <FileZipOutlined /> },
];

const STATUS_MAP: Record<string, { color: string; text: string; percent: number }> = {
  PENDING: { color: 'processing', text: '排队中', percent: 10 },
  PROCESSING: { color: 'warning', text: '导出中', percent: 50 },
  COMPLETED: { color: 'success', text: '完成', percent: 100 },
  FAILED: { color: 'error', text: '失败', percent: 0 },
};

export default function Step6_Export() {
  const { projectId } = useParams<{ projectId: string }>();
  const [exportType, setExportType] = useState<ExportType>('PDF');
  const [resolution, setResolution] = useState('1920x1080');
  const [jobStatus, setJobStatus] = useState<GenerationStatus | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { on } = useSocket(projectId);

  on('export:status', (data: unknown) => {
    const { status, outputUrl: url } = data as { status: GenerationStatus; outputUrl?: string };
    setJobStatus(status);
    if (url) setOutputUrl(url);
    if (status === 'COMPLETED') {
      setExporting(false);
      message.success('导出完成');
    }
    if (status === 'FAILED') {
      setExporting(false);
      message.error('导出失败');
    }
  });

  const handleExport = async () => {
    try {
      setExporting(true);
      setJobStatus('PENDING');
      setOutputUrl(null);
      await api.post('/export', {
        projectId,
        type: exportType,
        settings: { resolution },
      });
    } catch {
      message.error('导出请求失败');
      setExporting(false);
      setJobStatus(null);
    }
  };

  const statusInfo = jobStatus ? STATUS_MAP[jobStatus] : null;

  return (
    <StepLayout currentStep={6} projectId={projectId!}>
      <h3>步骤 6：导出</h3>

      <Card title="导出设置" style={{ maxWidth: 600, marginBottom: 24 }}>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>导出格式</label>
          <Radio.Group
            value={exportType}
            onChange={(e) => setExportType(e.target.value)}
            optionType="button"
            buttonStyle="solid"
          >
            {EXPORT_OPTIONS.map((opt) => (
              <Radio.Button key={opt.value} value={opt.value}>
                {opt.icon} {opt.label}
              </Radio.Button>
            ))}
          </Radio.Group>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>分辨率</label>
          <Select
            value={resolution}
            onChange={setResolution}
            style={{ width: 200 }}
            options={[
              { label: '1920x1080 (Full HD)', value: '1920x1080' },
              { label: '1280x720 (HD)', value: '1280x720' },
              { label: '3840x2160 (4K)', value: '3840x2160' },
            ]}
          />
        </div>

        <Button
          type="primary"
          size="large"
          onClick={handleExport}
          loading={exporting}
          icon={<DownloadOutlined />}
        >
          开始导出
        </Button>
      </Card>

      {statusInfo && (
        <Card title="导出进度">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Tag color={statusInfo.color}>{statusInfo.text}</Tag>
            <Progress percent={statusInfo.percent} style={{ flex: 1 }} />
          </div>
          {outputUrl && (
            <div style={{ marginTop: 16 }}>
              <Button type="primary" icon={<DownloadOutlined />} href={outputUrl} target="_blank">
                下载文件
              </Button>
            </div>
          )}
        </Card>
      )}
    </StepLayout>
  );
}
