import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu } from 'antd';
import {
  ProjectOutlined,
  PictureOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import ProjectList from './pages/ProjectList';
import AssetLibrary from './pages/AssetLibrary';
import Settings from './pages/Settings';
import Step1_StoryDirection from './pages/Step1_StoryDirection';
import Step2_StoryOutline from './pages/Step2_StoryOutline';
import Step3_Storyboard from './pages/Step3_Storyboard';
import Step4_GenerateFrames from './pages/Step4_GenerateFrames';
import Step5_GenerateVideos from './pages/Step5_GenerateVideos';
import Step6_Export from './pages/Step6_Export';
import './App.css';

const { Header, Content, Sider } = Layout;

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    {
      key: '/',
      icon: <ProjectOutlined />,
      label: '项目列表',
    },
    {
      key: '/assets',
      icon: <PictureOutlined />,
      label: '素材库',
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: '系统设置',
    },
  ];

  const selectedKey = ['/settings', '/assets'].find((p) => location.pathname.startsWith(p)) || '/';

  return (
    <Layout className="app-layout">
      <Header className="app-header">
        <div className="app-logo" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
          儿童动画分镜创作工作流
        </div>
        <SettingOutlined
          className="app-header-settings"
          onClick={() => navigate('/settings')}
          style={{ fontSize: 18, color: '#fff', cursor: 'pointer' }}
        />
      </Header>
      <Layout>
        <Sider className="app-sider" width={200} theme="light">
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            items={menuItems}
            onClick={({ key }) => navigate(key)}
            style={{ height: '100%', borderRight: 0 }}
          />
        </Sider>
        <Content className="app-content">
          <Routes>
            <Route path="/" element={<ProjectList />} />
            <Route path="/assets" element={<AssetLibrary />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/project/:projectId/step1" element={<Step1_StoryDirection />} />
            <Route path="/project/:projectId/step2" element={<Step2_StoryOutline />} />
            <Route path="/project/:projectId/step3" element={<Step3_Storyboard />} />
            <Route path="/project/:projectId/step4" element={<Step4_GenerateFrames />} />
            <Route path="/project/:projectId/step5" element={<Step5_GenerateVideos />} />
            <Route path="/project/:projectId/step6" element={<Step6_Export />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}

export default App;
