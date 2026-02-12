// ---- Enums as string unions ----

export type ProjectStatus =
  | 'DRAFT'
  | 'STORY_DIRECTION'
  | 'STORY_OUTLINE'
  | 'STORYBOARD'
  | 'GENERATING_FRAMES'
  | 'GENERATING_VIDEOS'
  | 'EXPORTING'
  | 'COMPLETED';

export type AssetType =
  | 'CHARACTER'
  | 'BACKGROUND'
  | 'PROP'
  | 'EFFECT'
  | 'AUDIO'
  | 'REFERENCE';

export type GenerationStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED';

export type ExportType =
  | 'PDF'
  | 'VIDEO'
  | 'ARCHIVE';

// ---- Interfaces ----

export interface Project {
  id: string;
  name: string;
  description?: string;
  status: ProjectStatus;
  storyDirection?: StoryDirection | null;
  storyOutline?: StoryOutline | null;
  episodes?: Episode[];
  assets?: Asset[];
  exports?: ExportJob[];
  createdAt: string;
  updatedAt: string;
}

export interface StoryDirection {
  id: string;
  projectId: string;
  genre: string;
  targetAge: string;
  artStyle: string;
  colorPalette: string;
  additionalNotes?: string;
  aiResponse?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoryOutline {
  id: string;
  projectId: string;
  title: string;
  synopsis: string;
  totalEpisodes: number;
  aiResponse?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Episode {
  id: string;
  projectId: string;
  episodeNumber: number;
  title: string;
  synopsis: string;
  scenes?: Scene[];
  createdAt: string;
  updatedAt: string;
}

export interface Scene {
  id: string;
  episodeId: string;
  sceneNumber: number;
  title: string;
  description: string;
  dialogues: string;
  cameraAngle: string;
  duration: number;
  generatedImages?: GeneratedImage[];
  generatedVideos?: GeneratedVideo[];
  createdAt: string;
  updatedAt: string;
}

export interface Asset {
  id: string;
  projectId?: string;
  name: string;
  type: AssetType;
  description?: string;
  fileUrl: string;
  thumbnailUrl?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedImage {
  id: string;
  sceneId: string;
  prompt: string;
  imageUrl?: string;
  status: GenerationStatus;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedVideo {
  id: string;
  sceneId: string;
  imageId?: string;
  prompt: string;
  videoUrl?: string;
  status: GenerationStatus;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ExportJob {
  id: string;
  projectId: string;
  type: ExportType;
  status: GenerationStatus;
  fileUrl?: string;
  settings?: Record<string, unknown>;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

// ---- Input types ----

export interface CreateProjectInput {
  name: string;
  description?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  status?: ProjectStatus;
}

export interface SaveStoryDirectionInput {
  genre: string;
  targetAge: string;
  artStyle: string;
  colorPalette: string;
  additionalNotes?: string;
  aiResponse?: string;
}

export interface SaveStoryOutlineInput {
  title: string;
  synopsis: string;
  totalEpisodes: number;
  aiResponse?: string;
}

export interface SaveEpisodeInput {
  episodeNumber: number;
  title: string;
  synopsis: string;
}

export interface SaveSceneInput {
  sceneNumber: number;
  title: string;
  description: string;
  dialogues: string;
  cameraAngle: string;
  duration: number;
}

export interface GenerateImageInput {
  sceneId: string;
  prompt: string;
}

export interface GenerateVideoInput {
  sceneId: string;
  imageId?: string;
  prompt: string;
}

export interface CreateExportInput {
  projectId: string;
  type: ExportType;
  settings?: Record<string, unknown>;
}

export interface UploadAssetInput {
  name: string;
  type: AssetType;
  description?: string;
  projectId?: string;
  file: File;
}
