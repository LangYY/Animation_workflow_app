import { useEffect, useState } from 'react';
import { Card, Button, Modal, Form, Input, Row, Col, Tag, Empty, Spin, Popconfirm, message } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import { fetchProjects, createProject, deleteProject } from '../store/projectSlice';

const STATUS_COLOR: Record<string, string> = {
  DRAFT: 'default',
  STORY_DIRECTION: 'processing',
  STORY_OUTLINE: 'processing',
  STORYBOARD: 'processing',
  GENERATING_FRAMES: 'warning',
  GENERATING_VIDEOS: 'warning',
  EXPORTING: 'warning',
  COMPLETED: 'success',
};

export default function ProjectList() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { list, loading } = useSelector((s: RootState) => s.projects);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    dispatch(fetchProjects());
  }, [dispatch]);

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      await dispatch(createProject(values)).unwrap();
      setModalOpen(false);
      form.resetFields();
      message.success('项目创建成功');
    } catch {
      message.error('创建失败');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await dispatch(deleteProject(id)).unwrap();
      message.success('已删除');
    } catch {
      message.error('删除失败');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2>我的项目</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          新建项目
        </Button>
      </div>

      <Spin spinning={loading}>
        {list.length === 0 && !loading ? (
          <Empty description="暂无项目，点击上方按钮创建" />
        ) : (
          <Row gutter={[16, 16]}>
            {list.map((p) => (
              <Col key={p.id} xs={24} sm={12} md={8} lg={6}>
                <Card
                  hoverable
                  onClick={() => navigate(`/project/${p.id}/step1`)}
                  actions={[
                    <Popconfirm
                      key="del"
                      title="确定删除此项目？"
                      onConfirm={(e) => {
                        e?.stopPropagation();
                        handleDelete(p.id);
                      }}
                      onCancel={(e) => e?.stopPropagation()}
                    >
                      <DeleteOutlined onClick={(e) => e.stopPropagation()} />
                    </Popconfirm>,
                  ]}
                >
                  <Card.Meta
                    title={p.name}
                    description={
                      <>
                        <div style={{ marginBottom: 8 }}>{p.description || '无描述'}</div>
                        <Tag color={STATUS_COLOR[p.status] || 'default'}>{p.status}</Tag>
                        <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
                          {new Date(p.createdAt).toLocaleDateString()}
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
        title="新建项目"
        open={modalOpen}
        onOk={handleCreate}
        onCancel={() => setModalOpen(false)}
        okText="创建"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="输入项目名称" />
          </Form.Item>
          <Form.Item name="description" label="项目描述">
            <Input.TextArea rows={3} placeholder="简要描述项目内容" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
