export type PushPlatform = 'ANDROID' | 'IOS';

export interface PushRegistration {
  id: string;
  userId: string;
  platform: PushPlatform;
  createdAt: string;
  updatedAt: string;
}
