import type { AuthApiResult } from './authApi';
import { requestJson } from './postsApi';
import type { Story, StoryGroup, StoryMediaType } from '../domain/story';

export interface CreateStoryBody {
  clientStoryId: string;
  mediaType: StoryMediaType;
  mediaUrl: string;
  durationSeconds?: number;
  caption?: string;
  location?: string;
}

export type StoriesApi = ReturnType<typeof createStoriesApi>;

export function createStoriesApi(apiBaseUrl: string) {
  function send<T>(
    accessToken: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: object,
  ): Promise<AuthApiResult<T>> {
    return requestJson<T>(fetch, `${apiBaseUrl}/stories${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  return {
    list: (token: string) => send<{ items: StoryGroup[] }>(token, 'GET', ''),
    create: (token: string, body: CreateStoryBody) =>
      send<Story>(token, 'POST', '', body),
    remove: (token: string, id: string) =>
      send<void>(token, 'DELETE', `/${id}`),
    view: (token: string, id: string) =>
      send<void>(token, 'POST', `/${id}/view`),
    react: (token: string, id: string, emoji: string) =>
      send<void>(token, 'PUT', `/${id}/reaction`, { emoji }),
    removeReaction: (token: string, id: string) =>
      send<void>(token, 'DELETE', `/${id}/reaction`),
  };
}
