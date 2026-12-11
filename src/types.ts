export type CreationType = 'game' | 'app';

export type TabId = 'plan' | 'build' | 'projects' | 'channel' | 'play' | 'feed';

export type VirtualFiles = Record<string, string>;

export interface CommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: number;
  likes?: number;
  editedAt?: number;
  isOwner?: boolean;
}

export interface Comment {
  id: string;
  author: string;
  text: string;
  createdAt: number;
  likes?: number;
  editedAt?: number;
  isOwner?: boolean;
  replies?: CommentReply[];
}

export type ProjectVote = 'like' | 'dislike';

export interface ChannelProfile {
  name: string;
  bio: string;
  avatarDataUrl?: string;
  avatarPresetId: string;
  updatedAt: number;
}

export interface PublishedProject {
  id: string;
  title: string;
  creator: string;
  desc: string;
  code: string;
  creationType: CreationType;
  coverImage?: string;
  likes: number;
  dislikes?: number;
  views: number;
  shares?: number;
  comments: Comment[];
  createdAt: number;
  gradient: string;
  userCreated?: boolean;
}

export interface PlanMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  isError?: boolean;
}

export interface SavedProject {
  id: string;
  title: string;
  prompt: string;
  code: string;
  files?: VirtualFiles;
  creation_type: CreationType;
  created_at: string;
  updated_at: string;
  messages?: ChatMessage[];
  buildMessages?: ChatMessage[];
  planMessages?: PlanMessage[];
}

export interface PromptAttachment {
  id: string;
  name: string;
  kind: 'image' | 'text';
  mimeType: string;
  dataUrl?: string;
  textContent?: string;
}

export type BuildStepId = 'inspect' | 'design' | 'write' | 'verify' | 'done';
export type BuildStepStatus = 'pending' | 'in_progress' | 'done' | 'error';

export interface BuildChecklistStep {
  id: BuildStepId;
  label: string;
  status: BuildStepStatus;
  startedAt?: number;
  completedAt?: number;
  detail?: string;
}

export interface BuildActivityEntry {
  id: string;
  kind: 'model' | 'plan' | 'file' | 'heal' | 'error' | 'info';
  text: string;
  filePath?: string;
  detail?: string;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  isError?: boolean;
  attachments?: PromptAttachment[];
  activities?: BuildActivityEntry[];
  generatedFiles?: string[];
  buildSteps?: BuildChecklistStep[];
  buildDurationMs?: number;
}
