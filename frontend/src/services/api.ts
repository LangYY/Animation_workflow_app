import axios from 'axios';
import type {
  Project,
  Asset,
  GeneratedImage,
  GeneratedVideo,
  ExportJob,
  CreateProjectInput,
  UpdateProjectInput,
  SaveStoryDirectionInput,
  SaveStoryOutlineInput,
  SaveEpisodeInput,
  SaveSceneInput,
  GenerateImageInput,
  GenerateVideoInput,
  CreateExportInput,
  StoryDirection,
  StoryOutline,
  Episode,
  Scene,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// ---- Projects ----

export const getProjects = () =>
  api.get<Project[]>('/projects').then((res) => res.data);

export const getProject = (id: string) =>
  api.get<Project>(`/projects/${id}`).then((res) => res.data);

export const createProject = (data: CreateProjectInput) =>
  api.post<Project>('/projects', data).then((res) => res.data);

export const updateProject = (id: string, data: UpdateProjectInput) =>
  api.put<Project>(`/projects/${id}`, data).then((res) => res.data);

export const deleteProject = (id: string) =>
  api.delete(`/projects/${id}`).then((res) => res.data);

// ---- Story Direction ----

export const saveStoryDirection = (projectId: string, data: SaveStoryDirectionInput) =>
  api.post<StoryDirection>(`/projects/${projectId}/story-direction`, data).then((res) => res.data);

export const generateStoryDirection = (projectId: string, data: SaveStoryDirectionInput) =>
  api.post<{ aiResponse: string }>(`/projects/${projectId}/story-direction/generate`, data).then((res) => res.data);

// ---- Story Outline ----

export const saveStoryOutline = (projectId: string, data: SaveStoryOutlineInput) =>
  api.post<StoryOutline>(`/projects/${projectId}/story-outline`, data).then((res) => res.data);

export const generateStoryOutline = (projectId: string) =>
  api.post<{ aiResponse: string }>(`/projects/${projectId}/story-outline/generate`).then((res) => res.data);

// ---- Episodes ----

export const getEpisodes = (projectId: string) =>
  api.get<Episode[]>(`/projects/${projectId}/episodes`).then((res) => res.data);

export const saveEpisode = (projectId: string, data: SaveEpisodeInput) =>
  api.post<Episode>(`/projects/${projectId}/episodes`, data).then((res) => res.data);

export const updateEpisode = (projectId: string, episodeId: string, data: Partial<SaveEpisodeInput>) =>
  api.put<Episode>(`/projects/${projectId}/episodes/${episodeId}`, data).then((res) => res.data);

export const deleteEpisode = (projectId: string, episodeId: string) =>
  api.delete(`/projects/${projectId}/episodes/${episodeId}`).then((res) => res.data);

// ---- Scenes ----

export const getScenes = (episodeId: string) =>
  api.get<Scene[]>(`/episodes/${episodeId}/scenes`).then((res) => res.data);

export const saveScene = (episodeId: string, data: SaveSceneInput) =>
  api.post<Scene>(`/episodes/${episodeId}/scenes`, data).then((res) => res.data);

export const updateScene = (episodeId: string, sceneId: string, data: Partial<SaveSceneInput>) =>
  api.put<Scene>(`/episodes/${episodeId}/scenes/${sceneId}`, data).then((res) => res.data);

export const deleteScene = (episodeId: string, sceneId: string) =>
  api.delete(`/episodes/${episodeId}/scenes/${sceneId}`).then((res) => res.data);

export const generateScenes = (episodeId: string) =>
  api.post<Scene[]>(`/episodes/${episodeId}/scenes/generate`).then((res) => res.data);

// ---- Assets ----

export const getAssets = (filters?: { type?: string; projectId?: string }) =>
  api.get<Asset[]>('/assets', { params: filters }).then((res) => res.data);

export const getAsset = (id: string) =>
  api.get<Asset>(`/assets/${id}`).then((res) => res.data);

export const uploadAsset = (formData: FormData) =>
  api.post<Asset>('/assets', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then((res) => res.data);

export const updateAsset = (id: string, data: Partial<Asset>) =>
  api.put<Asset>(`/assets/${id}`, data).then((res) => res.data);

export const deleteAsset = (id: string) =>
  api.delete(`/assets/${id}`).then((res) => res.data);

// ---- Generation: Images ----

export const generateImage = (data: GenerateImageInput) =>
  api.post<GeneratedImage>('/generation/image', data).then((res) => res.data);

export const getImageStatus = (imageId: string) =>
  api.get<GeneratedImage>(`/generation/image/${imageId}`).then((res) => res.data);

// ---- Generation: Videos ----

export const generateVideo = (data: GenerateVideoInput) =>
  api.post<GeneratedVideo>('/generation/video', data).then((res) => res.data);

export const getVideoStatus = (videoId: string) =>
  api.get<GeneratedVideo>(`/generation/video/${videoId}`).then((res) => res.data);

// ---- Export ----

export const createExport = (data: CreateExportInput) =>
  api.post<ExportJob>('/exports', data).then((res) => res.data);

export const getExportStatus = (exportId: string) =>
  api.get<ExportJob>(`/exports/${exportId}`).then((res) => res.data);

export const getExports = (projectId: string) =>
  api.get<ExportJob[]>(`/projects/${projectId}/exports`).then((res) => res.data);

export default api;
