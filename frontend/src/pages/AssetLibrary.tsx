import { useEffect, useState } from 'react';
import { Card, Button, Select, Row, Col, Tag, Empty, Spin, Upload, Modal, Form, Input, Popconfirm, message } from 'antd';
import { UploadOutlined, DeleteOutlined } from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import { fetchAssets, uploadAsset, deleteAsset } from '../store/assetSlice';
import type { AssetType } from '../types';

const ASSET_TYPES: { label: string; value: AssetType }[] = [
  { label: '角色', value: 'CHARACTER' },
  { label: '背景', value: 'BACKGROUND' },
  { label: '道具', value: 'PROP' },
  { label: '特效', value: 'EFFECT' },
  { label: '音频', value: 'AUDIO' },
  { label: '参考', value: 'REFERENCE' },
];

const TYPE_COLORS: Record<string, string> = {
  CHARACTER: 'blue',
  BACKGROUND: 'green',
  PROP: 'orange',
  EFFECT: 'purple',
  AUDIO: 'cyan',
  REFERENCE: 'magenta',
};

export default function AssetLibrary() {
  const dispatch = useDispatch<AppDispatch>();
  const { list, loading } = useSelector((s: RootState) => s.assets);
  const [typeFilter, setTypeFilter] = useState<AssetType | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    dispatch(fetchAssets(typeFilter ? { type: typeFilter } : undefined));
  }, [dispatch, typeFilter]);

  const handleUpload = async () => {
    try {
      const values = await form.validateFields();
      if (!file) {
        message.warning('请选择文件');
        return;
      }
      const formData = new FormData();
      formData.append('name', values.name);
      formData.append('type', values.type);
      if (values.description) formData.append('description', values.description);
      formData.append('file', file);
      await dispatch(uploadAsset(formData)).unwrap();
      setModalOpen(false);
      form.resetFields();
      setFile(null);
      message.success('上传成功');
    } catch {
      message.error('上传失败');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await dispatch(deleteAsset(id)).unwrap();
      message.success('已删除');
    } catch {
      message.error('删除失败');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2>资料库</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <Select
            allowClear
            placeholder="按类型筛选"
            style={{ width: 160 }}
            options={ASSET_TYPES}
            value={typeFilter}
            onChange={setTypeFilter}
          />
          <Button type="primary" icon={<UploadOutlined />} onClick={() => setModalOpen(true)}>
            上传素材
          </Button>
        </div>
      </div>

      <Spin spinning={loading}>
        {list.length === 0 && !loading ? (
          <Empty description="暂无素材" />
        ) : (
          <Row gutter={[16, 16]}>
            {list.map((asset) => (
              <Col key={asset.id} xs={24} sm={12} md={8} lg={6}>
                <Card
                  cover={
                    asset.thumbnailUrl || asset.fileUrl ? (
                      <img
                        alt={asset.name}
                        src={asset.thumbnailUrl || asset.fileUrl}
                        style={{ height: 160, objectFit: 'cover' }}
                      />
                    ) : (
                      <div style={{ height: 160, background: '#f0f0f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        无预览
                      </div>
                    )
                  }
                  actions={[
                    <Popconfirm key="del" title="确定删除？" onConfirm={() => handleDelete(asset.id)}>
                      <DeleteOutlined />
                    </Popconfirm>,
                  ]}
                >
                  <Card.Meta
                    title={asset.name}
                    description={
                      <>
                        <Tag color={TYPE_COLORS[asset.type]}>{asset.type}</Tag>
                        <div style={{ marginTop: 4, fontSize: 12, color: '#666' }}>
                          {asset.description || '无描述'}
                        </div>
                      </>
                    }
                  />
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Spin>

      <Modal
        title="上传素材"
        open={modalOpen}
        onOk={handleUpload}
        onCancel={() => { setModalOpen(false); setFile(null); }}
        okText="上传"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="type" label="类型" rules={[{ required: true }]}>
            <Select options={ASSET_TYPES} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item label="文件" required>
            <Upload
              beforeUpload={(f) => { setFile(f); return false; }}
              maxCount={1}
              onRemove={() => setFile(null)}
            >
              <Button icon={<UploadOutlined />}>选择文件</Button>
            </Upload>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
