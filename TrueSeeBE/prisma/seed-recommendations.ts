/**
 * Realistic, clustered, 100%-idempotent demo seed for TrueSee's
 * Adaptive Hybrid Filtering Recommendation System (For You + People You May Know).
 *
 * - Safe on production/Render DB: NEVER deletes users, posts, media, follows, or likes.
 * - Deterministic UUIDs for posts & comments + upserts on unique keys -> safe to re-run.
 * - Password for all demo accounts: Demo1234
 *
 * Run locally:
 *   npm run prisma:seed:demo
 * Run against Render (from PowerShell, without storing secrets in files):
 *   $env:DATABASE_URL="postgresql://..."; npm run prisma:seed:demo; Remove-Item Env:DATABASE_URL
 */
import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { PostVisibility } from '../src/generated/prisma/enums.js';

const DEMO_PASSWORD = 'Demo1234';

type ClusterKey = 'ai' | 'photo' | 'mobile' | 'food';

interface SeedUserSpec {
  key: string;
  cluster: ClusterKey | 'demo';
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  coverUrl: string;
  bio: string;
  category: string;
  location: string;
  work: string;
  website: string;
  isVerified: boolean;
  joinedIso: string;
}

interface SeedPostSpec {
  index: number;
  authorKey: string;
  cluster: ClusterKey;
  visibility: PostVisibility;
  minutesAgo: number;
  text: string;
  imageUrl: string;
}

interface ExistingEnrichSpec {
  email: string;
  bio: string;
  category: string;
  location: string;
  work: string;
  website: string;
  coverUrl: string;
}

function postUuid(index: number): string {
  return `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`;
}

function commentUuid(index: number): string {
  return `22222222-2222-4222-8222-${String(index).padStart(12, '0')}`;
}

function minutesBefore(nowMs: number, minutes: number): Date {
  return new Date(nowMs - minutes * 60 * 1000);
}

// Unique high-res Unsplash photo URLs grouped by topic
const AVATAR_POOL = [
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1504257432389-52343af06ae3?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1463453091185-61582044d556?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1519345182560-3f2917c472ef?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1521119989659-a83eee488004?w=240&h=240&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?w=240&h=240&fit=crop&crop=faces',
] as const;

const COVER_BY_CLUSTER: Record<ClusterKey | 'demo', readonly string[]> = {
  ai: [
    'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&h=500&fit=crop',
  ],
  photo: [
    'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=1200&h=500&fit=crop',
  ],
  mobile: [
    'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1504639725590-34d0984388bd?w=1200&h=500&fit=crop',
  ],
  food: [
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1493770348161-369560ae357d?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=1200&h=500&fit=crop',
  ],
  demo: [
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&h=500&fit=crop',
    'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1200&h=500&fit=crop',
  ],
};

const POST_IMAGES: Record<ClusterKey, readonly string[]> = {
  ai: [
    'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1535378917042-10a22c95931a?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1591696205602-2f950c417cb9?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=1200&h=800&fit=crop',
  ],
  photo: [
    'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1501594907352-04cda38ebc29?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1551632811-561732d1e306?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1200&h=800&fit=crop',
  ],
  mobile: [
    'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1504639725590-34d0984388bd?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1551650975-87deedd944c3?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1522542550221-31fd19575a2d?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1542831371-29b0f74f9713?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1587620962725-abab7fe55159?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1200&h=800&fit=crop',
  ],
  food: [
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1493770348161-369560ae357d?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1498804103079-a6351b050096?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1511920170033-f8396924c348?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=1200&h=800&fit=crop',
    'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=1200&h=800&fit=crop',
  ],
};

// Enrich existing seed.ts demo users so Profile Overlap works cleanly
const EXISTING_USER_ENRICH: ExistingEnrichSpec[] = [
  {
    email: 'kenji@truesee.demo',
    bio: 'City nights, neon reflections, and long-exposure urban photography.',
    category: 'Digital Creator',
    location: 'San Francisco, CA',
    work: 'Night Street Photographer',
    website: 'https://kenjis.photo',
    coverUrl: COVER_BY_CLUSTER.photo[0]!,
  },
  {
    email: 'elena@truesee.demo',
    bio: 'Documentary filmmaker covering wild trails and verified field journalism.',
    category: 'Digital Creator',
    location: 'San Francisco, CA',
    work: 'Documentary Filmmaker at FieldFrame',
    website: 'https://elenar.studio',
    coverUrl: COVER_BY_CLUSTER.photo[1]!,
  },
  {
    email: 'wire@truesee.demo',
    bio: 'Tracking viral video clips, press statements, and media verification alerts.',
    category: 'AI & Security',
    location: 'San Francisco, CA',
    work: 'Media Verification Desk',
    website: 'https://globalwire.news',
    coverUrl: COVER_BY_CLUSTER.ai[0]!,
  },
  {
    email: 'sam@truesee.demo',
    bio: 'Slow mornings, specialty pour-over coffee, and quiet cafe notebooks.',
    category: 'Food & Lifestyle',
    location: 'San Francisco, CA',
    work: 'Coffee Roaster & Writer',
    website: 'https://samortiz.coffee',
    coverUrl: COVER_BY_CLUSTER.food[0]!,
  },
  {
    email: 'leo@truesee.demo',
    bio: 'Building clean TypeScript services and reliable mobile sync engines.',
    category: 'Software Engineering',
    location: 'San Francisco, CA',
    work: 'Full-Stack Engineer at CloudLoop',
    website: 'https://leopark.dev',
    coverUrl: COVER_BY_CLUSTER.mobile[0]!,
  },
  {
    email: 'alex@truesee.demo',
    bio: 'Product design & human-centered C2PA digital provenance UX.',
    category: 'Software Engineering',
    location: 'San Francisco, CA',
    work: 'Staff Product Designer at Provenance Labs',
    website: 'https://alexm.design',
    coverUrl: COVER_BY_CLUSTER.mobile[1]!,
  },
  {
    email: 'sarah@truesee.demo',
    bio: 'Researching synthetic media policy, deepfake risk, and digital trust.',
    category: 'AI & Security',
    location: 'San Francisco, CA',
    work: 'AI Policy Analyst at Trust Institute',
    website: 'https://sarahj.org',
    coverUrl: COVER_BY_CLUSTER.ai[1]!,
  },
  {
    email: 'david@truesee.demo',
    bio: 'Field producer working on location with attested camera hardware.',
    category: 'Digital Creator',
    location: 'San Francisco, CA',
    work: 'Field Producer at TrueFrame Media',
    website: 'https://davidk.media',
    coverUrl: COVER_BY_CLUSTER.photo[2]!,
  },
];

const USERS: SeedUserSpec[] = [
  // Cluster 1: AI, Deepfake & Digital Forensics (6)
  {
    key: 'ai_khoa',
    cluster: 'ai',
    email: 'minhkhoa@truesee.demo',
    username: 'minhkhoa_ai',
    displayName: 'Minh Khoa',
    avatarUrl: AVATAR_POOL[0]!,
    coverUrl: COVER_BY_CLUSTER.ai[0]!,
    bio: 'Building on-device deepfake detectors & quantized ONNX models for mobile privacy.',
    category: 'AI & Security',
    location: 'Da Nang, VN',
    work: 'Computer Vision Engineer at Forensics Lab',
    website: 'https://minhkhoa.ai',
    isVerified: true,
    joinedIso: '2024-02-14T09:00:00.000Z',
  },
  {
    key: 'ai_ha',
    cluster: 'ai',
    email: 'thuhha@truesee.demo',
    username: 'thuha_cv',
    displayName: 'Thu Ha Le',
    avatarUrl: AVATAR_POOL[1]!,
    coverUrl: COVER_BY_CLUSTER.ai[1]!,
    bio: 'Researching EfficientNet benchmarks, FaceForensics++, and cross-dataset generalization.',
    category: 'AI & Security',
    location: 'Da Nang, VN',
    work: 'ML Research Scientist at VKU AI Lab',
    website: 'https://thuha.research',
    isVerified: true,
    joinedIso: '2024-04-03T08:30:00.000Z',
  },
  {
    key: 'ai_nina',
    cluster: 'ai',
    email: 'nina.chen@truesee.demo',
    username: 'ninachen_sec',
    displayName: 'Nina Chen',
    avatarUrl: AVATAR_POOL[3]!,
    coverUrl: COVER_BY_CLUSTER.ai[2]!,
    bio: 'Digital forensics analyst fighting synthetic video scams and voice cloning fraud.',
    category: 'AI & Security',
    location: 'San Francisco, CA',
    work: 'Deepfake Detection Analyst at ShieldNet',
    website: 'https://ninachen.sec',
    isVerified: true,
    joinedIso: '2024-06-21T14:15:00.000Z',
  },
  {
    key: 'ai_tuan',
    cluster: 'ai',
    email: 'tuankiet@truesee.demo',
    username: 'tuankiet_ml',
    displayName: 'Tuan Kiet Vo',
    avatarUrl: AVATAR_POOL[2]!,
    coverUrl: COVER_BY_CLUSTER.ai[3]!,
    bio: 'Deploying ML Kit face crops and FP32/INT8 ONNX Runtime pipelines on Android.',
    category: 'AI & Security',
    location: 'Da Nang, VN',
    work: 'On-Device Inference Engineer',
    website: 'https://tuankiet.dev',
    isVerified: false,
    joinedIso: '2024-09-10T11:00:00.000Z',
  },
  {
    key: 'ai_marcus',
    cluster: 'ai',
    email: 'marcus.wright@truesee.demo',
    username: 'marcus_trust',
    displayName: 'Marcus Wright',
    avatarUrl: AVATAR_POOL[4]!,
    coverUrl: COVER_BY_CLUSTER.ai[4]!,
    bio: 'C2PA content credentials, cryptographic media signing, and newsroom provenance.',
    category: 'AI & Security',
    location: 'San Francisco, CA',
    work: 'Media Integrity Researcher at Provenance Labs',
    website: 'https://marcuswright.io',
    isVerified: false,
    joinedIso: '2025-01-18T16:40:00.000Z',
  },
  {
    key: 'ai_phuong',
    cluster: 'ai',
    email: 'lanphuong@truesee.demo',
    username: 'lanphuong_ai',
    displayName: 'Lan Phuong',
    avatarUrl: AVATAR_POOL[5]!,
    coverUrl: COVER_BY_CLUSTER.ai[5]!,
    bio: 'Exploring calibration thresholds, ROC-AUC evaluation, and trustworthy AI verdicts.',
    category: 'AI & Security',
    location: 'Da Nang, VN',
    work: 'Applied AI Lead at Verity Tech',
    website: 'https://lanphuong.ai',
    isVerified: false,
    joinedIso: '2025-03-27T07:20:00.000Z',
  },

  // Cluster 2: Photography & Travel (6)
  {
    key: 'photo_vy',
    cluster: 'photo',
    email: 'thaovy@truesee.demo',
    username: 'thaovy_frames',
    displayName: 'Thao Vy Nguyen',
    avatarUrl: AVATAR_POOL[7]!,
    coverUrl: COVER_BY_CLUSTER.photo[0]!,
    bio: 'Chasing blue hour along Son Tra & Hai Van Pass. Raw, unedited landscape frames only.',
    category: 'Digital Creator',
    location: 'Da Nang, VN',
    work: 'Landscape Photographer',
    website: 'https://thaovy.photos',
    isVerified: true,
    joinedIso: '2024-01-20T06:00:00.000Z',
  },
  {
    key: 'photo_huy',
    cluster: 'photo',
    email: 'duchuy@truesee.demo',
    username: 'duchuy_lens',
    displayName: 'Duc Huy Tran',
    avatarUrl: AVATAR_POOL[6]!,
    coverUrl: COVER_BY_CLUSTER.photo[1]!,
    bio: 'Documenting misty mornings in Da Lat and quiet coastal highways across central Vietnam.',
    category: 'Digital Creator',
    location: 'Da Lat, VN',
    work: 'Travel Photojournalist',
    website: 'https://duchuy.studio',
    isVerified: false,
    joinedIso: '2024-05-12T10:30:00.000Z',
  },
  {
    key: 'photo_claire',
    cluster: 'photo',
    email: 'claire.b@truesee.demo',
    username: 'claire_visuals',
    displayName: 'Claire Bennett',
    avatarUrl: AVATAR_POOL[9]!,
    coverUrl: COVER_BY_CLUSTER.photo[2]!,
    bio: 'Hiking ridges with a 35mm lens. Sharing attested travel stories without generative fill.',
    category: 'Digital Creator',
    location: 'San Francisco, CA',
    work: 'Visual Storyteller',
    website: 'https://clairebennett.co',
    isVerified: true,
    joinedIso: '2024-07-04T12:00:00.000Z',
  },
  {
    key: 'photo_longp',
    cluster: 'photo',
    email: 'hoanglong.p@truesee.demo',
    username: 'hoanglong_drone',
    displayName: 'Hoang Long Pham',
    avatarUrl: AVATAR_POOL[8]!,
    coverUrl: COVER_BY_CLUSTER.photo[3]!,
    bio: 'Aerial cinematography over rice terraces, lagoons, and mountain sunrise trails.',
    category: 'Digital Creator',
    location: 'Da Nang, VN',
    work: 'Drone Cinematographer',
    website: 'https://hoanglong.aerial',
    isVerified: false,
    joinedIso: '2024-10-15T05:45:00.000Z',
  },
  {
    key: 'photo_mai',
    cluster: 'photo',
    email: 'ngoanhmai@truesee.demo',
    username: 'anhmai_street',
    displayName: 'Anh Mai Hoang',
    avatarUrl: AVATAR_POOL[11]!,
    coverUrl: COVER_BY_CLUSTER.photo[4]!,
    bio: 'Candid street photography, monsoon rain reflections, and honest analog color.',
    category: 'Digital Creator',
    location: 'Da Lat, VN',
    work: 'Street Photographer',
    website: 'https://anhmai.film',
    isVerified: false,
    joinedIso: '2025-02-02T09:10:00.000Z',
  },
  {
    key: 'photo_ryan',
    cluster: 'photo',
    email: 'ryan.brooks@truesee.demo',
    username: 'ryanb_outdoor',
    displayName: 'Ryan Brooks',
    avatarUrl: AVATAR_POOL[10]!,
    coverUrl: COVER_BY_CLUSTER.photo[5]!,
    bio: 'Alpine trails, camp coffee at dawn, and long-exposure Milky Way captures.',
    category: 'Digital Creator',
    location: 'San Francisco, CA',
    work: 'Outdoor Photographer',
    website: 'https://ryanbrooks.photo',
    isVerified: false,
    joinedIso: '2025-04-19T18:20:00.000Z',
  },

  // Cluster 3: Mobile Dev, React Native & DevOps (6)
  {
    key: 'mob_nam',
    cluster: 'mobile',
    email: 'haonam@truesee.demo',
    username: 'haonam_rn',
    displayName: 'Hao Nam Nguyen',
    avatarUrl: AVATAR_POOL[12]!,
    coverUrl: COVER_BY_CLUSTER.mobile[0]!,
    bio: 'React Native, Expo SDK, and Clean Architecture advocate crafting 60fps Android apps.',
    category: 'Software Engineering',
    location: 'Da Nang, VN',
    work: 'Senior React Native Engineer',
    website: 'https://haonam.dev',
    isVerified: true,
    joinedIso: '2024-03-08T08:00:00.000Z',
  },
  {
    key: 'mob_trang',
    cluster: 'mobile',
    email: 'thuytrang@truesee.demo',
    username: 'thuytrang_be',
    displayName: 'Thuy Trang Do',
    avatarUrl: AVATAR_POOL[13]!,
    coverUrl: COVER_BY_CLUSTER.mobile[1]!,
    bio: 'Designing NestJS ESM APIs, Prisma schemas, and strict PostgreSQL privacy queries.',
    category: 'Software Engineering',
    location: 'Da Nang, VN',
    work: 'Backend Architect at CloudVN',
    website: 'https://thuytrang.io',
    isVerified: false,
    joinedIso: '2024-06-01T13:30:00.000Z',
  },
  {
    key: 'mob_bao',
    cluster: 'mobile',
    email: 'giabao@truesee.demo',
    username: 'giabao_ops',
    displayName: 'Gia Bao Le',
    avatarUrl: AVATAR_POOL[14]!,
    coverUrl: COVER_BY_CLUSTER.mobile[2]!,
    bio: 'Automating Android APK/AAB signing with Fastlane, GitHub Actions, and Render PaaS.',
    category: 'Software Engineering',
    location: 'Ho Chi Minh City, VN',
    work: 'Mobile DevOps & Fastlane Lead',
    website: 'https://giabao.ops',
    isVerified: true,
    joinedIso: '2024-08-17T10:15:00.000Z',
  },
  {
    key: 'mob_linh',
    cluster: 'mobile',
    email: 'khanhlinh@truesee.demo',
    username: 'khanhlinh_ts',
    displayName: 'Khanh Linh Vu',
    avatarUrl: AVATAR_POOL[15]!,
    coverUrl: COVER_BY_CLUSTER.mobile[3]!,
    bio: 'Obsessed with strict TypeScript, offline-first SQLite WAL sync, and reliable queues.',
    category: 'Software Engineering',
    location: 'Da Nang, VN',
    work: 'TypeScript Full-Stack Developer',
    website: 'https://khanhlinh.dev',
    isVerified: false,
    joinedIso: '2024-11-23T09:40:00.000Z',
  },
  {
    key: 'mob_daniel',
    cluster: 'mobile',
    email: 'daniel.park@truesee.demo',
    username: 'danielpark_sys',
    displayName: 'Daniel Park',
    avatarUrl: AVATAR_POOL[16]!,
    coverUrl: COVER_BY_CLUSTER.mobile[4]!,
    bio: 'WebRTC video calls with LiveKit, Socket.IO presence, and idempotent retry protocols.',
    category: 'Software Engineering',
    location: 'Ho Chi Minh City, VN',
    work: 'Distributed Systems Engineer',
    website: 'https://danielpark.tech',
    isVerified: false,
    joinedIso: '2025-01-30T15:00:00.000Z',
  },
  {
    key: 'mob_quyen',
    cluster: 'mobile',
    email: 'myquyen@truesee.demo',
    username: 'myquyen_android',
    displayName: 'My Quyen Phan',
    avatarUrl: AVATAR_POOL[17]!,
    coverUrl: COVER_BY_CLUSTER.mobile[5]!,
    bio: 'Android Gradle performance, native patch workflows, and automated Jest testing.',
    category: 'Software Engineering',
    location: 'Da Nang, VN',
    work: 'Android Platform Engineer',
    website: 'https://myquyen.dev',
    isVerified: false,
    joinedIso: '2025-05-11T08:50:00.000Z',
  },

  // Cluster 4: Coffee, Food & Lifestyle (6)
  {
    key: 'food_nhi',
    cluster: 'food',
    email: 'yennhi@truesee.demo',
    username: 'yennhi_coffee',
    displayName: 'Yen Nhi Vo',
    avatarUrl: AVATAR_POOL[19]!,
    coverUrl: COVER_BY_CLUSTER.food[0]!,
    bio: 'Roasting Da Lat Arabica, dialing in espresso shots, and mapping cozy Da Nang cafes.',
    category: 'Food & Lifestyle',
    location: 'Da Nang, VN',
    work: 'Specialty Coffee Roaster',
    website: 'https://yennhi.coffee',
    isVerified: true,
    joinedIso: '2024-02-28T07:30:00.000Z',
  },
  {
    key: 'food_hung',
    cluster: 'food',
    email: 'quochung@truesee.demo',
    username: 'quochung_eats',
    displayName: 'Quoc Hung Dang',
    avatarUrl: AVATAR_POOL[18]!,
    coverUrl: COVER_BY_CLUSTER.food[1]!,
    bio: 'Late-night street food stories from Hanoi Old Quarter to central Vietnam markets.',
    category: 'Food & Lifestyle',
    location: 'Ha Noi, VN',
    work: 'Local Food Guide',
    website: 'https://quochung.eats',
    isVerified: false,
    joinedIso: '2024-04-22T11:20:00.000Z',
  },
  {
    key: 'food_an',
    cluster: 'food',
    email: 'thuandao@truesee.demo',
    username: 'thuan_barista',
    displayName: 'Thuan Dao',
    avatarUrl: AVATAR_POOL[20]!,
    coverUrl: COVER_BY_CLUSTER.food[2]!,
    bio: 'Pour-over recipes, latte art practice, and weekend brunch spots by the beach.',
    category: 'Food & Lifestyle',
    location: 'Da Nang, VN',
    work: 'Artisan Barista at Roast House',
    website: 'https://thuandao.brew',
    isVerified: false,
    joinedIso: '2024-08-05T08:10:00.000Z',
  },
  {
    key: 'food_han',
    cluster: 'food',
    email: 'giahan@truesee.demo',
    username: 'giahan_matcha',
    displayName: 'Gia Han Bui',
    avatarUrl: AVATAR_POOL[22]!,
    coverUrl: COVER_BY_CLUSTER.food[3]!,
    bio: 'Ceremonial matcha, homemade sourdough pastry, and calm Sunday kitchen rituals.',
    category: 'Food & Lifestyle',
    location: 'Ha Noi, VN',
    work: 'Matcha & Pastry Creator',
    website: 'https://giahan.bake',
    isVerified: false,
    joinedIso: '2024-12-03T10:05:00.000Z',
  },
  {
    key: 'food_khai',
    cluster: 'food',
    email: 'minhkhai@truesee.demo',
    username: 'minhkhai_kitchen',
    displayName: 'Minh Khai Ly',
    avatarUrl: AVATAR_POOL[21]!,
    coverUrl: COVER_BY_CLUSTER.food[4]!,
    bio: 'Testing healthy weekday meal prep, seasonal bowls, and vibrant culinary plating.',
    category: 'Food & Lifestyle',
    location: 'Da Nang, VN',
    work: 'Culinary Storyteller',
    website: 'https://minhkhai.kitchen',
    isVerified: false,
    joinedIso: '2025-03-14T12:30:00.000Z',
  },
  {
    key: 'food_sophia',
    cluster: 'food',
    email: 'sophia.lee@truesee.demo',
    username: 'sophialee_living',
    displayName: 'Sophia Lee',
    avatarUrl: AVATAR_POOL[23]!,
    coverUrl: COVER_BY_CLUSTER.food[5]!,
    bio: 'Slow living, seaside cafe journals, and minimal morning routines with warm espresso.',
    category: 'Food & Lifestyle',
    location: 'Ha Noi, VN',
    work: 'Slow Living Writer',
    website: 'https://sophialee.notes',
    isVerified: false,
    joinedIso: '2025-06-08T09:00:00.000Z',
  },

  // 2 Dedicated Thesis-Defense Demo Accounts
  {
    key: 'demo_newbie',
    cluster: 'demo',
    email: 'newbie@truesee.demo',
    username: 'minh_newbie',
    displayName: 'Minh Tran',
    avatarUrl: AVATAR_POOL[24]!,
    coverUrl: COVER_BY_CLUSTER.demo[0]!,
    bio: 'Just joined TrueSee to explore verified photography and tech updates.',
    category: 'Student',
    location: 'Da Nang, VN',
    work: 'CS Student at VKU',
    website: 'https://vku.udn.vn',
    isVerified: false,
    joinedIso: '2026-12-19T08:00:00.000Z',
  },
  {
    key: 'demo_devfan',
    cluster: 'demo',
    email: 'dev_fan@truesee.demo',
    username: 'quang_dev',
    displayName: 'Quang Nguyen',
    avatarUrl: AVATAR_POOL[25]!,
    coverUrl: COVER_BY_CLUSTER.demo[1]!,
    bio: 'Final-year CS student excited about on-device deepfake AI, React Native & DevOps.',
    category: 'Software Engineering',
    location: 'Da Nang, VN',
    work: 'Mobile & AI Developer at VKU',
    website: 'https://github.com/fino-2401ft/TrueSee',
    isVerified: false,
    joinedIso: '2026-09-01T08:00:00.000Z',
  },
];

// 48 realistic posts (42 PUBLIC + 6 FOLLOWERS) with strategic timestamps:
// - Food cluster: 15–90m ago -> sits at TOP of Latest tab
// - AI & Mobile clusters: 6h–30h ago -> jumps to TOP of For You for dev_fan@truesee.demo!
// - Photo cluster: 3h–44h ago (post #13 is viral trending for newbie cold-start!)
const POSTS: SeedPostSpec[] = [
  // Cluster 4 — Food & Coffee (12 posts, NEWEST: 15m..95m ago)
  {
    index: 1,
    authorKey: 'food_nhi',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 15,
    text: 'Freshly roasted Da Lat bourbon espresso dialed in at 19g in, 38g out. Sweet caramel aroma makes Monday mornings in Da Nang so much calmer.',
    imageUrl: POST_IMAGES.food[0]!,
  },
  {
    index: 2,
    authorKey: 'food_hung',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 22,
    text: 'Rainy night street food walk around Hanoi Old Quarter. Nothing beats hot broth, crispy bread, and warm conversation after a long week.',
    imageUrl: POST_IMAGES.food[1]!,
  },
  {
    index: 3,
    authorKey: 'food_an',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 31,
    text: 'Practicing tulip latte art during the quiet 7am cafe rush. Microfoam texture finally came out silky without a single bubble.',
    imageUrl: POST_IMAGES.food[2]!,
  },
  {
    index: 4,
    authorKey: 'food_han',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 40,
    text: 'Whisked ceremonial Uji matcha over oat milk with warm homemade sourdough pastry. Simple Sunday kitchen brunch rituals are unbeatable.',
    imageUrl: POST_IMAGES.food[3]!,
  },
  {
    index: 5,
    authorKey: 'food_khai',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 48,
    text: 'Testing a fresh weekday lunch bowl: grilled salmon, avocado, sesame dressing, and pickled radish. Fast culinary meal prep that stays crisp.',
    imageUrl: POST_IMAGES.food[4]!,
  },
  {
    index: 6,
    authorKey: 'food_sophia',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 56,
    text: 'Slow morning notebook session at a sunlit seaside cafe with iced espresso. Taking thirty offline minutes before opening any laptop.',
    imageUrl: POST_IMAGES.food[5]!,
  },
  {
    index: 7,
    authorKey: 'food_nhi',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 64,
    text: 'V60 pour-over brew guide using 92C water and a 45-second bloom. Bright citrus notes shine through when you grind medium-coarse.',
    imageUrl: POST_IMAGES.food[6]!,
  },
  {
    index: 8,
    authorKey: 'food_hung',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 72,
    text: 'Found a hidden noodle stall near the morning market serving homemade chili oil. Local food guides always miss the smallest corners.',
    imageUrl: POST_IMAGES.food[7]!,
  },
  {
    index: 9,
    authorKey: 'food_an',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 79,
    text: 'Weekend brunch cold brew tonic with fresh orange peel and rosemary. Refreshing cafe pairing for sunny coastal afternoons.',
    imageUrl: POST_IMAGES.food[8]!,
  },
  {
    index: 10,
    authorKey: 'food_han',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 86,
    text: 'Overnight cinnamon croissant dough rising perfectly before the early bake. Sharing my full matcha glaze recipe with followers soon.',
    imageUrl: POST_IMAGES.food[9]!,
  },
  {
    index: 11,
    authorKey: 'food_khai',
    cluster: 'food',
    visibility: 'PUBLIC',
    minutesAgo: 91,
    text: 'Artisan wood-fired sourdough pizza night with fresh basil and blistered crust. Proof that simple seasonal ingredients always win.',
    imageUrl: POST_IMAGES.food[10]!,
  },
  {
    index: 12,
    authorKey: 'food_sophia',
    cluster: 'food',
    visibility: 'FOLLOWERS', // Private — dev_fan does NOT follow food_sophia -> must NOT leak!
    minutesAgo: 95,
    text: 'Followers-only cafe tasting notes from our secret rooftop coffee meetup tonight. Thank you everyone who joined offline.',
    imageUrl: POST_IMAGES.food[11]!,
  },

  // Cluster 2 — Photography & Travel (12 posts, 3h..44h ago)
  {
    index: 13,
    authorKey: 'photo_vy',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 210,
    text: 'Sunrise breaking through low clouds above Hai Van Pass this morning. Captured raw on a 35mm lens with zero generative fill — pure mountain light.',
    imageUrl: POST_IMAGES.photo[0]!,
  },
  {
    index: 14,
    authorKey: 'photo_huy',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 320,
    text: 'Fog drifting across Da Lat pine hills right after dawn. Documentary travel photography always rewards waking up an hour before everyone else.',
    imageUrl: POST_IMAGES.photo[1]!,
  },
  {
    index: 15,
    authorKey: 'photo_claire',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 440,
    text: 'Ridge trail overlooking the Pacific fog bank. Every frame uploaded here is camera-attested so readers can trust the landscape is real.',
    imageUrl: POST_IMAGES.photo[2]!,
  },
  {
    index: 16,
    authorKey: 'photo_longp',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 580,
    text: 'Golden hour drone frame above winding coastal roads and turquoise lagoons. Central Vietnam shines brightest from 120 meters in the air.',
    imageUrl: POST_IMAGES.photo[3]!,
  },
  {
    index: 17,
    authorKey: 'photo_mai',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 720,
    text: 'Monsoon rain reflections across a quiet street crossing. Honest analog color and candid motion tell the best travel stories.',
    imageUrl: POST_IMAGES.photo[4]!,
  },
  {
    index: 18,
    authorKey: 'photo_ryan',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 900,
    text: 'Alpine camp sunrise at 2,400 meters with warm coffee and crisp mountain air. Waiting twenty minutes for first light changed the whole shot.',
    imageUrl: POST_IMAGES.photo[5]!,
  },
  {
    index: 19,
    authorKey: 'photo_vy',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 1120,
    text: 'Blue hour silhouettes along Son Tra peninsula after the fishing boats head out. Long-exposure tripod photography keeps every wave silky.',
    imageUrl: POST_IMAGES.photo[6]!,
  },
  {
    index: 20,
    authorKey: 'photo_huy',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 1380,
    text: 'Golden bridge fog and misty valleys early Tuesday. Always pack a microfiber cloth when chasing highland waterfall trails.',
    imageUrl: POST_IMAGES.photo[7]!,
  },
  {
    index: 21,
    authorKey: 'photo_claire',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 1620,
    text: 'Late afternoon city skyline reflections from the ferry deck. Raw street photography proves real light is far more nuanced than AI renders.',
    imageUrl: POST_IMAGES.photo[8]!,
  },
  {
    index: 22,
    authorKey: 'photo_longp',
    cluster: 'photo',
    visibility: 'PUBLIC',
    minutesAgo: 1900,
    text: 'Hike up the northern ridge trail before noon heat. Aerial panorama captured cleanly with neutral color grading and honest sky detail.',
    imageUrl: POST_IMAGES.photo[9]!,
  },
  {
    index: 23,
    authorKey: 'photo_mai',
    cluster: 'photo',
    visibility: 'FOLLOWERS', // Private — dev_fan does NOT follow photo_mai
    minutesAgo: 2100,
    text: 'Followers-only behind-the-scenes contact sheet from my Da Lat night street photography zine. Appreciate everyone supporting unedited film.',
    imageUrl: POST_IMAGES.photo[10]!,
  },
  {
    index: 24,
    authorKey: 'photo_ryan',
    cluster: 'photo',
    visibility: 'FOLLOWERS', // Private — dev_fan does NOT follow photo_ryan
    minutesAgo: 2400,
    text: 'Followers-only Milky Way RAW exposure settings and lens notes from last weekend camp ridge hike.',
    imageUrl: POST_IMAGES.photo[11]!,
  },

  // Cluster 1 — AI, Deepfake & Security (12 posts, 6h..28h ago -> jumps to TOP of For You!)
  {
    index: 25,
    authorKey: 'ai_khoa',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 380,
    text: 'Benchmarked our quantized EfficientNet-B0 ONNX deepfake detector directly on Android CPU. Offline inference finishes in under two seconds with zero cloud upload.',
    imageUrl: POST_IMAGES.ai[0]!,
  },
  {
    index: 26,
    authorKey: 'ai_ha',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 460,
    text: 'Cross-dataset evaluation on FaceForensics++ C23 and DFDC proves calibration matters more than raw accuracy. A cautious Uncertain band prevents false deepfake bans.',
    imageUrl: POST_IMAGES.ai[1]!,
  },
  {
    index: 27,
    authorKey: 'ai_nina',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 540,
    text: 'Three subtle forensic signals in synthetic press-statement videos: temporal mouth warping, inconsistent blink rhythm, and mismatched lighting provenance.',
    imageUrl: POST_IMAGES.ai[2]!,
  },
  {
    index: 28,
    authorKey: 'ai_tuan',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 660,
    text: 'Piping ML Kit largest-face crops straight into onnxruntime-react-native lets users verify suspicious deepfake clips completely offline during travel.',
    imageUrl: POST_IMAGES.ai[3]!,
  },
  {
    index: 29,
    authorKey: 'ai_marcus',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 780,
    text: 'C2PA digital provenance combined with on-device deepfake forensics gives newsrooms both cryptographic trust and visual verification.',
    imageUrl: POST_IMAGES.ai[4]!,
  },
  {
    index: 30,
    authorKey: 'ai_phuong',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 900,
    text: 'ROC-AUC parity check between PyTorch and exported FP32 ONNX model hit 100% verdict agreement on 700 paired face samples. Ready for mobile release.',
    imageUrl: POST_IMAGES.ai[5]!,
  },
  {
    index: 31,
    authorKey: 'ai_khoa',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 1080,
    text: 'Why on-device deepfake detection beats third-party web checkers: sensitive private videos never leave the user phone by default.',
    imageUrl: POST_IMAGES.ai[6]!,
  },
  {
    index: 32,
    authorKey: 'ai_ha',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 1240,
    text: 'Comparing adaptive hybrid filtering weights for cold-start social users. Blending content similarity with Jaccard neighbor signals keeps feeds relevant immediately.',
    imageUrl: POST_IMAGES.ai[7]!,
  },
  {
    index: 33,
    authorKey: 'ai_nina',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 1380,
    text: 'Real-time voice cloning scams jumped sharply in APAC this year. Combining video forensics with strict per-post privacy protects families online.',
    imageUrl: POST_IMAGES.ai[8]!,
  },
  {
    index: 34,
    authorKey: 'ai_tuan',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 1500,
    text: 'Always delete extracted video frames and temporary ML Kit face crops right after ONNX inference finishes so local cache stays clean and private.',
    imageUrl: POST_IMAGES.ai[9]!,
  },
  {
    index: 35,
    authorKey: 'ai_marcus',
    cluster: 'ai',
    visibility: 'PUBLIC',
    minutesAgo: 1620,
    text: 'Why 3-class AI verdicts (Real, Uncertain, Fake) should attach strictly to each clip and never permanently label human accounts.',
    imageUrl: POST_IMAGES.ai[10]!,
  },
  {
    index: 36,
    authorKey: 'ai_khoa',
    cluster: 'ai',
    visibility: 'FOLLOWERS', // Private — dev_fan FOLLOWS ai_khoa -> ALLOWED!
    minutesAgo: 410,
    text: 'Followers-only note: testing our next INT8 ONNX quantization script for faster mid-range Android deepfake scans before defense day.',
    imageUrl: POST_IMAGES.ai[11]!,
  },

  // Cluster 3 — Mobile Dev, React Native & DevOps (12 posts, 7h..29h ago -> jumps to TOP of For You!)
  {
    index: 37,
    authorKey: 'mob_nam',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 420,
    text: 'Clean Architecture in React Native keeps src/domain pure TypeScript with zero UI or Expo SDK imports. Unit tests run in three seconds with full confidence.',
    imageUrl: POST_IMAGES.mobile[0]!,
  },
  {
    index: 38,
    authorKey: 'mob_trang',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 500,
    text: 'Enforcing per-post FOLLOWERS visibility straight inside PostgreSQL queries with NestJS and Prisma prevents accidental leaks before ranking ever runs.',
    imageUrl: POST_IMAGES.mobile[1]!,
  },
  {
    index: 39,
    authorKey: 'mob_bao',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 620,
    text: 'Our Fastlane Android release workflow now decodes PKCS12 keystores from GitHub Secrets, verifies APKs via apksigner, and publishes milestone builds automatically.',
    imageUrl: POST_IMAGES.mobile[2]!,
  },
  {
    index: 40,
    authorKey: 'mob_linh',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 740,
    text: 'Offline-first SQLite WAL storage plus UUID idempotency keys eliminate duplicate posts and lost drafts whenever mobile networks drop inside elevators.',
    imageUrl: POST_IMAGES.mobile[3]!,
  },
  {
    index: 41,
    authorKey: 'mob_daniel',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 860,
    text: 'Pairing LiveKit WebRTC rooms with server-signed access tokens and Socket.IO call signaling delivers crisp real-time video calls inside mobile chat.',
    imageUrl: POST_IMAGES.mobile[4]!,
  },
  {
    index: 42,
    authorKey: 'mob_quyen',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 980,
    text: 'Inlining the Expo release signing plugin into app.config.ts fixed CJS loading during expo prebuild and made CI Android Gradle builds completely reproducible.',
    imageUrl: POST_IMAGES.mobile[5]!,
  },
  {
    index: 43,
    authorKey: 'mob_nam',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 1140,
    text: 'Strict TypeScript plus ESLint zero-warnings catch subtle race conditions in React Native feed tabs before users ever tap rapidly between Latest and For You.',
    imageUrl: POST_IMAGES.mobile[6]!,
  },
  {
    index: 44,
    authorKey: 'mob_trang',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 1300,
    text: 'Continuous deployment on Render PaaS with Zod env validation and PostgreSQL /health probes keeps our NestJS 12 API reliable without manual SSH deploys.',
    imageUrl: POST_IMAGES.mobile[7]!,
  },
  {
    index: 45,
    authorKey: 'mob_bao',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 1460,
    text: 'Always run Ruby/Fastlane setup after JS lint checks on GitHub Actions so vendor/bundle gem scripts never break ESLint strict TypeScript rules.',
    imageUrl: POST_IMAGES.mobile[8]!,
  },
  {
    index: 46,
    authorKey: 'mob_linh',
    cluster: 'mobile',
    visibility: 'PUBLIC',
    minutesAgo: 1600,
    text: 'Exponential backoff retry queues in syncRunner handle flaky 4G connections gracefully while surfacing failed 4xx operations for manual user retry.',
    imageUrl: POST_IMAGES.mobile[9]!,
  },
  {
    index: 47,
    authorKey: 'mob_nam',
    cluster: 'mobile',
    visibility: 'FOLLOWERS', // Private — dev_fan FOLLOWS mob_nam -> ALLOWED!
    minutesAgo: 450,
    text: 'Followers-only checklist: our pre-release React Native verification checklist before pushing milestone-3 signed APK builds.',
    imageUrl: POST_IMAGES.mobile[10]!,
  },
  {
    index: 48,
    authorKey: 'mob_trang',
    cluster: 'mobile',
    visibility: 'FOLLOWERS', // Private — dev_fan FOLLOWS mob_trang -> ALLOWED!
    minutesAgo: 560,
    text: 'Followers-only preview: querying viewer likes separately in Prisma fixes isLikedByMe accuracy even on posts with over 50 likes.',
    imageUrl: POST_IMAGES.mobile[11]!,
  },
];

// Clustered Follow Graph — intentionally NOT a full clique so 2-hop mutuals shine!
const FOLLOW_EDGES: Array<[string, string]> = [
  // Cluster 1 (AI) internal partial graph
  ['ai_khoa', 'ai_ha'],
  ['ai_khoa', 'ai_nina'],
  ['ai_khoa', 'ai_tuan'],
  ['ai_khoa', 'ai_marcus'],
  ['ai_khoa', 'ai_phuong'],
  ['ai_ha', 'ai_khoa'],
  ['ai_ha', 'ai_nina'],
  ['ai_ha', 'ai_tuan'],
  ['ai_ha', 'ai_phuong'],
  ['ai_nina', 'ai_khoa'],
  ['ai_nina', 'ai_marcus'],
  ['ai_nina', 'ai_tuan'],
  ['ai_nina', 'ai_phuong'],
  ['ai_tuan', 'ai_khoa'],
  ['ai_tuan', 'ai_ha'],
  ['ai_marcus', 'ai_nina'],
  ['ai_marcus', 'ai_phuong'],
  ['ai_phuong', 'ai_khoa'],

  // Cluster 2 (Photo) internal partial graph
  ['photo_vy', 'photo_huy'],
  ['photo_vy', 'photo_claire'],
  ['photo_vy', 'photo_longp'],
  ['photo_vy', 'photo_mai'],
  ['photo_vy', 'photo_ryan'],
  ['photo_huy', 'photo_vy'],
  ['photo_huy', 'photo_claire'],
  ['photo_huy', 'photo_longp'],
  ['photo_huy', 'photo_mai'],
  ['photo_claire', 'photo_vy'],
  ['photo_claire', 'photo_huy'],
  ['photo_claire', 'photo_ryan'],
  ['photo_longp', 'photo_vy'],
  ['photo_longp', 'photo_huy'],
  ['photo_mai', 'photo_vy'],
  ['photo_ryan', 'photo_claire'],

  // Cluster 3 (Mobile/DevOps) internal partial graph
  ['mob_nam', 'mob_trang'],
  ['mob_nam', 'mob_bao'],
  ['mob_nam', 'mob_linh'],
  ['mob_nam', 'mob_daniel'],
  ['mob_nam', 'mob_quyen'],
  ['mob_trang', 'mob_nam'],
  ['mob_trang', 'mob_bao'],
  ['mob_trang', 'mob_linh'],
  ['mob_trang', 'mob_daniel'],
  ['mob_trang', 'mob_quyen'],
  ['mob_bao', 'mob_nam'],
  ['mob_bao', 'mob_quyen'],
  ['mob_linh', 'mob_nam'],
  ['mob_linh', 'mob_trang'],
  ['mob_daniel', 'mob_nam'],
  ['mob_quyen', 'mob_bao'],

  // Cluster 4 (Food & Coffee) internal partial graph
  ['food_nhi', 'food_hung'],
  ['food_nhi', 'food_an'],
  ['food_nhi', 'food_han'],
  ['food_nhi', 'food_khai'],
  ['food_nhi', 'food_sophia'],
  ['food_hung', 'food_nhi'],
  ['food_hung', 'food_khai'],
  ['food_an', 'food_nhi'],
  ['food_an', 'food_han'],
  ['food_han', 'food_sophia'],
  ['food_khai', 'food_nhi'],
  ['food_sophia', 'food_han'],

  // Cross-cluster bridges between AI & Mobile (realistic tech community)
  ['ai_khoa', 'mob_nam'],
  ['ai_khoa', 'mob_bao'],
  ['ai_ha', 'mob_linh'],
  ['ai_tuan', 'mob_quyen'],
  ['mob_nam', 'ai_khoa'],
  ['mob_nam', 'ai_tuan'],
  ['mob_trang', 'ai_ha'],
  ['mob_trang', 'ai_phuong'],

  // Demo account: dev_fan@truesee.demo (WARM HYBRID: 5 direct follows -> rich 2-hop mutuals!)
  ['demo_devfan', 'ai_khoa'],
  ['demo_devfan', 'ai_ha'],
  ['demo_devfan', 'ai_nina'],
  ['demo_devfan', 'mob_nam'],
  ['demo_devfan', 'mob_trang'],
  // Note: dev_fan does NOT follow ai_tuan, ai_marcus, ai_phuong, mob_bao, mob_linh, mob_daniel, mob_quyen
  // -> People You May Know will rank them cleanly with 5, 4, 3, 2 mutual connections!
  // Note: demo_newbie has ZERO follows & ZERO interactions -> α = 0 (cold_start)!
];

const THREADED_COMMENTS: Array<{
  idx: number;
  postIndex: number;
  authorKey: string;
  content: string;
  replyToIdx?: number;
}> = [
  {
    idx: 1,
    postIndex: 25,
    authorKey: 'ai_ha',
    content:
      'Under 2 seconds on CPU is impressive! Did you keep FP32 weights or test INT8 quantization too?',
  },
  {
    idx: 2,
    postIndex: 25,
    authorKey: 'ai_khoa',
    content:
      'Kept FP32 (16 MB) for exact parity with PyTorch first; INT8 benchmark is next!',
    replyToIdx: 1,
  },
  {
    idx: 3,
    postIndex: 25,
    authorKey: 'demo_devfan',
    content:
      'Running EfficientNet-B0 ONNX completely offline is exactly why privacy-first detection works.',
  },
  {
    idx: 4,
    postIndex: 26,
    authorKey: 'ai_nina',
    content:
      'The Uncertain verdict band saves newsrooms from making unfair accusations on noisy clips.',
  },
  {
    idx: 5,
    postIndex: 26,
    authorKey: 'ai_phuong',
    content:
      'Totally agree — calibration curves should always accompany ROC-AUC numbers.',
  },
  {
    idx: 6,
    postIndex: 27,
    authorKey: 'ai_marcus',
    content:
      'Pairing those visual forensics cues with C2PA provenance gives huge confidence.',
  },
  {
    idx: 7,
    postIndex: 28,
    authorKey: 'mob_nam',
    content:
      'Clean ML Kit + onnxruntime-react-native integration without leaking frames to the cloud!',
  },
  {
    idx: 8,
    postIndex: 31,
    authorKey: 'ai_tuan',
    content:
      'Users definitely trust checking sensitive clips more when zero bytes leave the device.',
  },
  {
    idx: 9,
    postIndex: 32,
    authorKey: 'demo_devfan',
    content:
      'Adaptive alpha scaling from cold-start to 0.65 collaborative weight is super neat.',
  },
  {
    idx: 10,
    postIndex: 37,
    authorKey: 'mob_linh',
    content:
      'Keeping src/domain completely free of React Native imports makes Jest tests fly.',
  },
  {
    idx: 11,
    postIndex: 37,
    authorKey: 'mob_nam',
    content: 'Exactly — 223 mobile tests finish in ~3 seconds locally now.',
    replyToIdx: 10,
  },
  {
    idx: 12,
    postIndex: 38,
    authorKey: 'mob_daniel',
    content:
      'Filtering FOLLOWERS right inside SQL guarantees private posts never touch the scorer.',
  },
  {
    idx: 13,
    postIndex: 39,
    authorKey: 'mob_quyen',
    content:
      'Seeing apksigner verify inside GitHub Actions before publishing the release is clean DevOps.',
  },
  {
    idx: 14,
    postIndex: 39,
    authorKey: 'demo_devfan',
    content: 'Automated Fastlane signing saves so much manual release stress!',
  },
  {
    idx: 15,
    postIndex: 40,
    authorKey: 'mob_trang',
    content:
      'Composite unique constraints on (authorId, clientPostId) saved us from duplicate retries.',
  },
  {
    idx: 16,
    postIndex: 41,
    authorKey: 'mob_bao',
    content:
      'LiveKit token signing on NestJS keeps call rooms locked down nicely.',
  },
  {
    idx: 17,
    postIndex: 42,
    authorKey: 'mob_nam',
    content:
      'Inlining the plugin into app.config.ts was such a clean fix for Expo prebuild.',
  },
  {
    idx: 18,
    postIndex: 43,
    authorKey: 'mob_linh',
    content:
      'Sequence guards in PostsScreen completely kill stale tab overwrites!',
  },
  {
    idx: 19,
    postIndex: 44,
    authorKey: 'mob_bao',
    content:
      'Zod env validation at boot catches bad Render secrets immediately.',
  },
  {
    idx: 20,
    postIndex: 13,
    authorKey: 'photo_claire',
    content:
      'The cloud layer over Hai Van Pass is unreal — love how clean the unedited colors look!',
  },
  {
    idx: 21,
    postIndex: 13,
    authorKey: 'photo_vy',
    content: 'Thank you Claire! Left the lodge at 4:40am to catch that light.',
    replyToIdx: 20,
  },
  {
    idx: 22,
    postIndex: 13,
    authorKey: 'photo_huy',
    content: 'Instant save for my next central Vietnam trip.',
  },
  {
    idx: 23,
    postIndex: 14,
    authorKey: 'photo_mai',
    content: 'Da Lat pine mist never disappoints at dawn.',
  },
  {
    idx: 24,
    postIndex: 15,
    authorKey: 'photo_ryan',
    content: 'That Pacific fog bank looks peaceful from the ridge.',
  },
  {
    idx: 25,
    postIndex: 16,
    authorKey: 'photo_vy',
    content: 'Clean drone framing — those turquoise lagoon lines are stunning.',
  },
  {
    idx: 26,
    postIndex: 1,
    authorKey: 'food_an',
    content:
      'Da Lat bourbon has such a lovely honey finish when pulled at 1:2.',
  },
  {
    idx: 27,
    postIndex: 1,
    authorKey: 'food_sophia',
    content: 'Saving this spot for my next trip down to Da Nang!',
  },
  {
    idx: 28,
    postIndex: 2,
    authorKey: 'food_khai',
    content: 'Late-night Hanoi broth in the rain is pure comfort food.',
  },
  {
    idx: 29,
    postIndex: 3,
    authorKey: 'food_nhi',
    content: 'Those tulip layers are super crisp and symmetrical!',
  },
  {
    idx: 30,
    postIndex: 4,
    authorKey: 'food_nhi',
    content: 'Ceremonial Uji matcha over oat milk is unbeatable.',
  },
];

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required');
  }

  const isRemoteSsl =
    url.includes('.render.com') || url.includes('sslmode=require');
  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: url,
      ...(isRemoteSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    }),
  });

  try {
    console.log(
      `Seeding realistic recommendation dataset (${isRemoteSsl ? 'TLS remote' : 'local'})…`,
    );

    const passwordHash = await argon2.hash(DEMO_PASSWORD, {
      type: argon2.argon2id,
    });

    // 1) Enrich existing seed.ts demo accounts without deleting anything
    let enrichedCount = 0;
    for (const spec of EXISTING_USER_ENRICH) {
      const existing = await prisma.user.findUnique({
        where: { email: spec.email },
        select: { id: true },
      });
      if (!existing) continue;
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          bio: spec.bio,
          category: spec.category,
          location: spec.location,
          work: spec.work,
          website: spec.website,
          coverUrl: spec.coverUrl,
        },
      });
      enrichedCount += 1;
    }

    // 2) Upsert 26 realistic users (24 community + newbie + dev_fan)
    const userIdByKey = new Map<string, string>();
    const keysByCluster: Record<ClusterKey, string[]> = {
      ai: [],
      photo: [],
      mobile: [],
      food: [],
    };

    for (const u of USERS) {
      const row = await prisma.user.upsert({
        where: { email: u.email },
        update: {
          username: u.username,
          displayName: u.displayName,
          avatarUrl: u.avatarUrl,
          coverUrl: u.coverUrl,
          bio: u.bio,
          category: u.category,
          location: u.location,
          work: u.work,
          website: u.website,
          isVerified: u.isVerified,
        },
        create: {
          email: u.email,
          passwordHash,
          username: u.username,
          displayName: u.displayName,
          avatarUrl: u.avatarUrl,
          coverUrl: u.coverUrl,
          bio: u.bio,
          category: u.category,
          location: u.location,
          work: u.work,
          website: u.website,
          isVerified: u.isVerified,
          createdAt: new Date(u.joinedIso),
        },
        select: { id: true },
      });
      userIdByKey.set(u.key, row.id);
      if (u.cluster !== 'demo') {
        keysByCluster[u.cluster].push(u.key);
      }
    }

    // Optionally include Maya Lin (from seed.ts) as a 2-hop bridge viewer
    const mayaUser = await prisma.user.findUnique({
      where: { email: 'maya@truesee.demo' },
      select: { id: true },
    });

    // 3) Upsert 48 realistic posts with deterministic clientPostId UUIDs
    const nowMs = Date.now();
    const postIdByIndex = new Map<number, string>();
    for (const p of POSTS) {
      const authorId = userIdByKey.get(p.authorKey);
      if (!authorId) continue;
      const clientPostId = postUuid(p.index);
      const createdAt = minutesBefore(nowMs, p.minutesAgo);

      const post = await prisma.post.upsert({
        where: {
          authorId_clientPostId: { authorId, clientPostId },
        },
        update: {
          text: p.text,
          visibility: p.visibility,
          createdAt,
        },
        create: {
          authorId,
          clientPostId,
          text: p.text,
          visibility: p.visibility,
          createdAt,
          engagementBoostLikes: 0,
          engagementBoostComments: 0,
          engagementBoostShares: 0,
        },
        select: { id: true },
      });
      postIdByIndex.set(p.index, post.id);

      const mediaCount = await prisma.postMedia.count({
        where: { postId: post.id },
      });
      if (mediaCount === 0) {
        await prisma.postMedia.create({
          data: {
            postId: post.id,
            mediaType: 'IMAGE',
            url: p.imageUrl,
          },
        });
      }
    }

    // 4) Build clustered 2-hop Follow graph (idempotent upsert)
    let followCount = 0;
    for (const [followerKey, followingKey] of FOLLOW_EDGES) {
      const followerId = userIdByKey.get(followerKey);
      const followingId = userIdByKey.get(followingKey);
      if (!followerId || !followingId || followerId === followingId) continue;
      await prisma.follow.upsert({
        where: { followerId_followingId: { followerId, followingId } },
        update: {},
        create: { followerId, followingId },
      });
      followCount += 1;
    }

    // Add gentle 2-hop bridges for Maya Lin (only 3 follows -> leaves plenty of mutuals to discover!)
    if (mayaUser) {
      for (const bridgeKey of ['photo_vy', 'photo_claire', 'ai_khoa']) {
        const followingId = userIdByKey.get(bridgeKey);
        if (!followingId) continue;
        await prisma.follow.upsert({
          where: {
            followerId_followingId: { followerId: mayaUser.id, followingId },
          },
          update: {},
          create: { followerId: mayaUser.id, followingId },
        });
        followCount += 1;
      }
    }

    // 5) Real clustered likes (drives Jaccard CF + Trending cold-start + co-liked users)
    let likeCount = 0;
    for (const p of POSTS) {
      const postId = postIdByIndex.get(p.index);
      if (!postId) continue;
      const peers = keysByCluster[p.cluster].filter((k) => k !== p.authorKey);
      const likers = new Set<string>(peers);

      // Viral trending photography post (#13) so newbie cold-start highlights Trending now
      if (p.index === 13) {
        for (const k of [
          ...keysByCluster.ai,
          ...keysByCluster.mobile,
          ...keysByCluster.food.slice(0, 3),
        ]) {
          likers.add(k);
        }
      }
      // Cross-cluster engagement between AI & Mobile engineers
      if (p.cluster === 'ai' && p.index <= 30) {
        likers.add('mob_nam');
        likers.add('mob_trang');
      }
      if (p.cluster === 'mobile' && p.index <= 42) {
        likers.add('ai_khoa');
        likers.add('ai_ha');
      }

      for (const lk of likers) {
        const userId = userIdByKey.get(lk);
        if (!userId) continue;
        await prisma.postLike.upsert({
          where: { postId_userId: { postId, userId } },
          update: {},
          create: { postId, userId },
        });
        likeCount += 1;
      }
    }

    // Warm hybrid likes for dev_fan@truesee.demo (10 strong AI & Mobile likes -> α = 0.65!)
    const devFanId = userIdByKey.get('demo_devfan');
    if (devFanId) {
      for (const idx of [25, 26, 27, 28, 30, 31, 37, 38, 39, 40]) {
        const postId = postIdByIndex.get(idx);
        if (!postId) continue;
        await prisma.postLike.upsert({
          where: { postId_userId: { postId, userId: devFanId } },
          update: {},
          create: { postId, userId: devFanId },
        });
        likeCount += 1;
      }
    }

    // Co-likes for Maya Lin so she gets Shared interests + Popular with similar users
    if (mayaUser) {
      for (const idx of [13, 14, 15, 16, 25, 26, 29]) {
        const postId = postIdByIndex.get(idx);
        if (!postId) continue;
        await prisma.postLike.upsert({
          where: { postId_userId: { postId, userId: mayaUser.id } },
          update: {},
          create: { postId, userId: mayaUser.id },
        });
        likeCount += 1;
      }
    }

    // 6) Threaded realistic comments (deterministic UUIDs via upsert)
    const commentIdByIdx = new Map<number, string>();
    for (const c of THREADED_COMMENTS) {
      const postId = postIdByIndex.get(c.postIndex);
      const userId = userIdByKey.get(c.authorKey);
      if (!postId || !userId) continue;
      const id = commentUuid(c.idx);
      const parentId = c.replyToIdx
        ? (commentIdByIdx.get(c.replyToIdx) ?? null)
        : null;
      await prisma.postComment.upsert({
        where: { id },
        update: { content: c.content },
        create: { id, postId, userId, parentId, content: c.content },
      });
      commentIdByIdx.set(c.idx, id);
    }

    // 7) Real clustered shares (idempotent upsert on postId_userId)
    const sharePairs: Array<[number, string]> = [
      [25, 'ai_ha'],
      [25, 'ai_nina'],
      [25, 'demo_devfan'],
      [26, 'ai_khoa'],
      [26, 'ai_phuong'],
      [27, 'ai_khoa'],
      [27, 'ai_tuan'],
      [28, 'mob_nam'],
      [30, 'ai_ha'],
      [32, 'demo_devfan'],
      [37, 'mob_trang'],
      [37, 'mob_linh'],
      [38, 'mob_nam'],
      [39, 'mob_nam'],
      [39, 'mob_quyen'],
      [39, 'demo_devfan'],
      [40, 'mob_trang'],
      [41, 'mob_nam'],
      [42, 'mob_bao'],
      [13, 'photo_huy'],
      [13, 'photo_claire'],
      [13, 'photo_longp'],
      [13, 'photo_ryan'],
      [14, 'photo_vy'],
      [15, 'photo_vy'],
      [1, 'food_an'],
      [1, 'food_sophia'],
      [2, 'food_khai'],
      [4, 'food_nhi'],
    ];
    let shareCount = 0;
    for (const [postIndex, userKey] of sharePairs) {
      const postId = postIdByIndex.get(postIndex);
      const userId = userIdByKey.get(userKey);
      if (!postId || !userId) continue;
      await prisma.postShare.upsert({
        where: { postId_userId: { postId, userId } },
        update: {},
        create: { postId, userId },
      });
      shareCount += 1;
    }

    console.log('✓ Recommendation demo seed complete!');
    console.table([
      { metric: 'Existing demo users enriched', count: enrichedCount },
      { metric: 'New realistic users upserted', count: USERS.length },
      {
        metric: 'Posts upserted (42 PUBLIC, 6 FOLLOWERS)',
        count: POSTS.length,
      },
      { metric: 'Follow edges upserted (2-hop graph)', count: followCount },
      { metric: 'PostLikes upserted', count: likeCount },
      { metric: 'PostComments upserted', count: THREADED_COMMENTS.length },
      { metric: 'PostShares upserted', count: shareCount },
    ]);
    console.log(
      '\nDemo accounts (password: Demo1234):\n' +
        '  - newbie@truesee.demo  -> 0 signals (cold_start, alpha = 0)\n' +
        '  - dev_fan@truesee.demo -> 20+ signals (warm hybrid, alpha = 0.65, AI & Mobile)\n' +
        '  - maya@truesee.demo    -> balanced Creator + AI/Photo 2-hop mutuals',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
