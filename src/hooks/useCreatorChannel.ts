import { useState, useCallback, useMemo } from 'react';
import type {
  ChannelProfile,
  Comment,
  CommentReply,
  CreationType,
  ProjectVote,
  PublishedProject,
} from '@/types';

const CHANNEL_PROFILE_KEY = 'endlock_channel_profile';
const PUBLISHED_PROJECTS_KEY = 'endlock_published_projects';
const PROJECT_VOTES_KEY = 'endlock_project_votes';
const COMMENT_LIKES_KEY = 'endlock_comment_likes';

export function countProjectComments(comments: Comment[]): number {
  if (!Array.isArray(comments)) return 0;
  return comments.reduce(
    (sum, c) => sum + 1 + (Array.isArray(c.replies) ? c.replies.length : 0),
    0
  );
}

export interface AvatarPreset {
  id: string;
  label: string;
  gradient: string;
  accent: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'indigo-orbit', label: 'Indigo Orbit', gradient: 'from-indigo-600 via-violet-600 to-cyan-500', accent: 'text-white' },
  { id: 'emerald-pulse', label: 'Emerald Studio', gradient: 'from-emerald-500 via-teal-500 to-cyan-600', accent: 'text-white' },
  { id: 'sunset-arcade', label: 'Arcade Flame', gradient: 'from-amber-500 via-orange-500 to-rose-600', accent: 'text-white' },
  { id: 'crimson-forge', label: 'Cyber Forge', gradient: 'from-rose-600 via-pink-600 to-violet-600', accent: 'text-white' },
  { id: 'slate-pro', label: 'Slate Studio', gradient: 'from-slate-800 via-slate-700 to-indigo-800', accent: 'text-white' },
  { id: 'sky-wave', label: 'Sky Horizon', gradient: 'from-sky-500 via-blue-600 to-indigo-600', accent: 'text-white' },
];

const COVER_GRADIENTS = [
  'from-indigo-500/20 via-violet-500/15 to-cyan-500/20',
  'from-emerald-500/20 via-teal-500/15 to-sky-500/20',
  'from-amber-500/20 via-orange-500/15 to-rose-500/20',
  'from-cyan-500/20 via-blue-500/15 to-indigo-500/20',
  'from-fuchsia-500/20 via-purple-500/15 to-indigo-500/20',
];

function genId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function defaultProfile(): ChannelProfile {
  return {
    name: 'Indie Creator',
    bio: 'Building playable 2D/3D games and interactive web apps.',
    avatarPresetId: AVATAR_PRESETS[0].id,
    updatedAt: Date.now(),
  };
}

function loadChannelProfile(): ChannelProfile {
  try {
    const raw = localStorage.getItem(CHANNEL_PROFILE_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw) as Partial<ChannelProfile>;
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Indie Creator',
      bio: typeof parsed.bio === 'string' ? parsed.bio : defaultProfile().bio,
      avatarDataUrl: typeof parsed.avatarDataUrl === 'string' ? parsed.avatarDataUrl : undefined,
      avatarPresetId:
        typeof parsed.avatarPresetId === 'string' &&
        AVATAR_PRESETS.some(p => p.id === parsed.avatarPresetId)
          ? parsed.avatarPresetId
          : AVATAR_PRESETS[0].id,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return defaultProfile();
  }
}

function normalizeReply(raw: Partial<CommentReply>): CommentReply {
  return {
    id: raw.id || genId(),
    author: raw.author || 'Player',
    text: raw.text || '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    likes: typeof raw.likes === 'number' && raw.likes >= 0 ? raw.likes : 0,
    ...(typeof raw.editedAt === 'number' ? { editedAt: raw.editedAt } : {}),
    ...(typeof raw.isOwner === 'boolean' ? { isOwner: raw.isOwner } : {}),
  };
}

function normalizeComment(raw: Partial<Comment>): Comment {
  return {
    id: raw.id || genId(),
    author: raw.author || 'Player',
    text: raw.text || '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    likes: typeof raw.likes === 'number' && raw.likes >= 0 ? raw.likes : 0,
    ...(typeof raw.editedAt === 'number' ? { editedAt: raw.editedAt } : {}),
    ...(typeof raw.isOwner === 'boolean' ? { isOwner: raw.isOwner } : {}),
    replies: Array.isArray(raw.replies) ? raw.replies.map(r => normalizeReply(r)) : [],
  };
}

function normalizePublishedProject(item: Partial<PublishedProject>): PublishedProject {
  return {
    id: item.id || genId(),
    title: item.title || 'Untitled Build',
    creator: item.creator || 'Indie Creator',
    desc: item.desc || 'Interactive AI-built game or web app.',
    code: item.code || '',
    creationType: item.creationType === 'app' ? 'app' : 'game',
    ...(typeof item.coverImage === 'string' && item.coverImage
      ? { coverImage: item.coverImage }
      : {}),
    likes: typeof item.likes === 'number' && item.likes >= 0 ? item.likes : 0,
    dislikes: typeof item.dislikes === 'number' && item.dislikes >= 0 ? item.dislikes : 0,
    views: typeof item.views === 'number' && item.views >= 0 ? item.views : 0,
    shares: typeof item.shares === 'number' && item.shares >= 0 ? item.shares : 0,
    comments: Array.isArray(item.comments) ? item.comments.map(c => normalizeComment(c)) : [],
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
    gradient: item.gradient || COVER_GRADIENTS[0],
    userCreated: item.userCreated ?? true,
  };
}

function loadPublishedProjects(): PublishedProject[] {
  try {
    const raw = localStorage.getItem(PUBLISHED_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(item => normalizePublishedProject(item));
  } catch {
    return [];
  }
}

function loadProjectVotes(): Record<string, ProjectVote> {
  try {
    const raw = localStorage.getItem(PROJECT_VOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, ProjectVote> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      if (v === 'like' || v === 'dislike') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function loadCommentLikes(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COMMENT_LIKES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      if (v === true) clean[k] = true;
    }
    return clean;
  } catch {
    return {};
  }
}

function persistJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage full or unavailable
  }
}

const MAX_AVATAR_DATA_URL_BYTES = 150 * 1024;

export async function resizeAvatarImage(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported image format'));
    image.src = rawUrl;
  });

  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;

  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  for (const q of [0.84, 0.72, 0.56, 0.42]) {
    const webp = canvas.toDataURL('image/webp', q);
    if (webp.startsWith('data:image/webp') && webp.length <= MAX_AVATAR_DATA_URL_BYTES) {
      return webp;
    }
    const jpeg = canvas.toDataURL('image/jpeg', q);
    if (jpeg.length <= MAX_AVATAR_DATA_URL_BYTES) return jpeg;
  }
  return canvas.toDataURL('image/jpeg', 0.42);
}

export interface ChannelAnalyticsTotals {
  totalPublished: number;
  totalPlays: number;
  totalLikes: number;
  totalDislikes: number;
  totalComments: number;
  totalShares: number;
}

export function useCreatorChannel() {
  const [channelProfile, setChannelProfile] = useState<ChannelProfile>(() => loadChannelProfile());
  const [publishedProjects, setPublishedProjects] = useState<PublishedProject[]>(() =>
    loadPublishedProjects()
  );
  const [projectVotes, setProjectVotes] = useState<Record<string, ProjectVote>>(() =>
    loadProjectVotes()
  );
  const [commentLikes, setCommentLikes] = useState<Record<string, boolean>>(() =>
    loadCommentLikes()
  );

  const updateChannelProfile = useCallback((updates: Partial<ChannelProfile>) => {
    setChannelProfile(prev => {
      const next: ChannelProfile = {
        ...prev,
        ...updates,
        name: (updates.name ?? prev.name).trim() || 'Indie Creator',
        bio: (updates.bio ?? prev.bio).trim(),
        updatedAt: Date.now(),
      };
      persistJson(CHANNEL_PROFILE_KEY, next);
      return next;
    });
  }, []);

  const publishProject = useCallback(
    (input: {
      title: string;
      creator?: string;
      desc: string;
      code: string;
      creationType: CreationType;
      coverImage?: string;
    }) => {
      const creatorName = (input.creator || '').trim() || channelProfile.name || 'Indie Creator';
      const newProject: PublishedProject = {
        id: genId(),
        title: input.title.trim() || 'Untitled Build',
        creator: creatorName,
        desc: input.desc.trim() || 'A custom AI-built game or web app.',
        code: input.code,
        creationType: input.creationType,
        ...(input.coverImage ? { coverImage: input.coverImage } : {}),
        likes: 0,
        dislikes: 0,
        views: 0,
        shares: 0,
        comments: [],
        createdAt: Date.now(),
        gradient: COVER_GRADIENTS[Math.floor(Math.random() * COVER_GRADIENTS.length)],
        userCreated: true,
      };
      setPublishedProjects(prev => {
        const next = [newProject, ...prev];
        persistJson(PUBLISHED_PROJECTS_KEY, next);
        return next;
      });
      return newProject;
    },
    [channelProfile.name]
  );

  const updatePublishedProject = useCallback(
    (
      projectId: string,
      updates: { title?: string; desc?: string; coverImage?: string | null }
    ) => {
      setPublishedProjects(prev => {
        const next = prev.map(p => {
          if (p.id !== projectId) return p;
          const updated: PublishedProject = {
            ...p,
            title:
              typeof updates.title === 'string' && updates.title.trim()
                ? updates.title.trim()
                : p.title,
            desc:
              typeof updates.desc === 'string'
                ? updates.desc.trim() || p.desc
                : p.desc,
          };
          if (updates.coverImage === null || updates.coverImage === '') {
            delete updated.coverImage;
          } else if (typeof updates.coverImage === 'string') {
            updated.coverImage = updates.coverImage;
          }
          return updated;
        });
        persistJson(PUBLISHED_PROJECTS_KEY, next);
        return next;
      });
    },
    []
  );

  const recordPlay = useCallback((projectId: string) => {
    setPublishedProjects(prev => {
      const next = prev.map(p =>
        p.id === projectId ? { ...p, views: (p.views || 0) + 1 } : p
      );
      persistJson(PUBLISHED_PROJECTS_KEY, next);
      return next;
    });
  }, []);

  const rateProject = useCallback((projectId: string, vote: ProjectVote) => {
    setProjectVotes(prevVotes => {
      const existing = prevVotes[projectId];
      const nextVotes = { ...prevVotes };
      let likeDelta = 0;
      let dislikeDelta = 0;

      if (existing === vote) {
        delete nextVotes[projectId];
        if (vote === 'like') likeDelta = -1;
        else dislikeDelta = -1;
      } else {
        nextVotes[projectId] = vote;
        if (vote === 'like') {
          likeDelta = 1;
          if (existing === 'dislike') dislikeDelta = -1;
        } else {
          dislikeDelta = 1;
          if (existing === 'like') likeDelta = -1;
        }
      }

      persistJson(PROJECT_VOTES_KEY, nextVotes);

      setPublishedProjects(prevProjects => {
        const nextProjects = prevProjects.map(p => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            likes: Math.max(0, (p.likes || 0) + likeDelta),
            dislikes: Math.max(0, (p.dislikes || 0) + dislikeDelta),
          };
        });
        persistJson(PUBLISHED_PROJECTS_KEY, nextProjects);
        return nextProjects;
      });

      return nextVotes;
    });
  }, []);

  const recordShare = useCallback((projectId: string) => {
    setPublishedProjects(prev => {
      const next = prev.map(p =>
        p.id === projectId ? { ...p, shares: (p.shares || 0) + 1 } : p
      );
      persistJson(PUBLISHED_PROJECTS_KEY, next);
      return next;
    });
  }, []);

  const addComment = useCallback(
    (projectId: string, text: string, author?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const comment: Comment = {
        id: genId(),
        author: (author || channelProfile.name || 'You').trim(),
        text: trimmed,
        createdAt: Date.now(),
        likes: 0,
        isOwner: true,
        replies: [],
      };
      setPublishedProjects(prev => {
        const next = prev.map(p =>
          p.id === projectId ? { ...p, comments: [...p.comments, comment] } : p
        );
        persistJson(PUBLISHED_PROJECTS_KEY, next);
        return next;
      });
    },
    [channelProfile.name]
  );

  const addCommentReply = useCallback(
    (projectId: string, parentCommentId: string, text: string, author?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const reply: CommentReply = {
        id: genId(),
        author: (author || channelProfile.name || 'You').trim(),
        text: trimmed,
        createdAt: Date.now(),
        likes: 0,
        isOwner: true,
      };
      setPublishedProjects(prev => {
        const next = prev.map(p => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            comments: p.comments.map(c =>
              c.id === parentCommentId
                ? { ...c, replies: [...(c.replies || []), reply] }
                : c
            ),
          };
        });
        persistJson(PUBLISHED_PROJECTS_KEY, next);
        return next;
      });
    },
    [channelProfile.name]
  );

  const toggleCommentLike = useCallback(
    (projectId: string, commentId: string, replyId?: string) => {
      const targetKey = replyId ? `${commentId}:${replyId}` : commentId;
      setCommentLikes(prevLikes => {
        const wasLiked = Boolean(prevLikes[targetKey]);
        const nextLikes = { ...prevLikes };
        if (wasLiked) {
          delete nextLikes[targetKey];
        } else {
          nextLikes[targetKey] = true;
        }
        persistJson(COMMENT_LIKES_KEY, nextLikes);

        const delta = wasLiked ? -1 : 1;
        setPublishedProjects(prevProjects => {
          const nextProjects = prevProjects.map(p => {
            if (p.id !== projectId) return p;
            return {
              ...p,
              comments: p.comments.map(c => {
                if (c.id !== commentId) return c;
                if (!replyId) {
                  return { ...c, likes: Math.max(0, (c.likes || 0) + delta) };
                }
                return {
                  ...c,
                  replies: (c.replies || []).map(r =>
                    r.id === replyId
                      ? { ...r, likes: Math.max(0, (r.likes || 0) + delta) }
                      : r
                  ),
                };
              }),
            };
          });
          persistJson(PUBLISHED_PROJECTS_KEY, nextProjects);
          return nextProjects;
        });

        return nextLikes;
      });
    },
    []
  );

  const editComment = useCallback(
    (projectId: string, commentId: string, newText: string, replyId?: string) => {
      const trimmed = newText.trim();
      if (!trimmed) return;
      const now = Date.now();
      setPublishedProjects(prev => {
        const next = prev.map(p => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            comments: p.comments.map(c => {
              if (c.id !== commentId) return c;
              if (!replyId) {
                return { ...c, text: trimmed, editedAt: now };
              }
              return {
                ...c,
                replies: (c.replies || []).map(r =>
                  r.id === replyId ? { ...r, text: trimmed, editedAt: now } : r
                ),
              };
            }),
          };
        });
        persistJson(PUBLISHED_PROJECTS_KEY, next);
        return next;
      });
    },
    []
  );

  const deleteComment = useCallback(
    (projectId: string, commentId: string, replyId?: string) => {
      setPublishedProjects(prev => {
        const next = prev.map(p => {
          if (p.id !== projectId) return p;
          if (!replyId) {
            return {
              ...p,
              comments: p.comments.filter(c => c.id !== commentId),
            };
          }
          return {
            ...p,
            comments: p.comments.map(c =>
              c.id === commentId
                ? { ...c, replies: (c.replies || []).filter(r => r.id !== replyId) }
                : c
            ),
          };
        });
        persistJson(PUBLISHED_PROJECTS_KEY, next);
        return next;
      });
    },
    []
  );

  const deletePublishedProject = useCallback((projectId: string) => {
    setPublishedProjects(prev => {
      const next = prev.filter(p => p.id !== projectId);
      persistJson(PUBLISHED_PROJECTS_KEY, next);
      return next;
    });
  }, []);

  const analytics = useMemo<ChannelAnalyticsTotals>(() => {
    return publishedProjects.reduce<ChannelAnalyticsTotals>(
      (acc, p) => {
        acc.totalPublished += 1;
        acc.totalPlays += p.views || 0;
        acc.totalLikes += p.likes || 0;
        acc.totalDislikes += p.dislikes || 0;
        acc.totalComments += countProjectComments(p.comments);
        acc.totalShares += p.shares || 0;
        return acc;
      },
      {
        totalPublished: 0,
        totalPlays: 0,
        totalLikes: 0,
        totalDislikes: 0,
        totalComments: 0,
        totalShares: 0,
      }
    );
  }, [publishedProjects]);

  return {
    channelProfile,
    publishedProjects,
    projectVotes,
    commentLikes,
    analytics,
    updateChannelProfile,
    publishProject,
    updatePublishedProject,
    recordPlay,
    rateProject,
    recordShare,
    addComment,
    addCommentReply,
    toggleCommentLike,
    editComment,
    deleteComment,
    deletePublishedProject,
  };
}
