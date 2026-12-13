/**
 * Demo seed for TrueSee newsfeed, notifications, and messenger.
 * Password for all demo accounts: Demo1234
 *
 * Run: npm run prisma:seed
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import {
  ConversationMemberRole,
  ConversationType,
  MessageKind,
} from '../src/generated/prisma/enums.js';

const DEMO_PASSWORD = 'Demo1234';

const AVATARS = {
  maya: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&h=200&fit=crop',
  kenji:
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&h=200&fit=crop',
  elena:
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&h=200&fit=crop',
  wire: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&h=200&fit=crop',
  sam: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&h=200&fit=crop',
  leo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&h=200&fit=crop',
  alex: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&h=200&fit=crop',
  sarah:
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&h=200&fit=crop',
  david:
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&h=200&fit=crop',
} as const;

function directKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

function minutesAgo(nowMs: number, minutes: number): Date {
  return new Date(nowMs - minutes * 60 * 1000);
}

const MEDIA = {
  mountain:
    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&h=800&fit=crop',
  press:
    'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=1200&h=800&fit=crop',
  city: 'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?w=800&h=1200&fit=crop',
  trail:
    'https://images.unsplash.com/photo-1551632811-561732d1e306?w=800&h=1200&fit=crop',
  cafe: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&h=800&fit=crop',
} as const;

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });

  const passwordHash = await argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
  });

  console.log('Seeding demo users…');

  const maya = await prisma.user.upsert({
    where: { email: 'maya@truesee.demo' },
    update: {
      displayName: 'Maya Lin',
      username: 'mayalin_lens',
      avatarUrl: AVATARS.maya,
      coverUrl:
        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&h=600&fit=crop',
      isVerified: true,
      bio: 'Capturing unedited moments. Exploring C2PA digital provenance & synthetic media transparency.',
      category: 'Digital Creator',
      location: 'San Francisco, CA',
      website: 'https://mayalin.lens',
      work: 'Lead Imaging Specialist at Provenance Labs',
      postsCountBoost: 1395,
      followersCountBoost: 28495,
      followingCountBoost: 407,
    },
    create: {
      email: 'maya@truesee.demo',
      passwordHash,
      displayName: 'Maya Lin',
      username: 'mayalin_lens',
      avatarUrl: AVATARS.maya,
      coverUrl:
        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&h=600&fit=crop',
      isVerified: true,
      bio: 'Capturing unedited moments. Exploring C2PA digital provenance & synthetic media transparency.',
      category: 'Digital Creator',
      location: 'San Francisco, CA',
      website: 'https://mayalin.lens',
      work: 'Lead Imaging Specialist at Provenance Labs',
      postsCountBoost: 1395,
      followersCountBoost: 28495,
      followingCountBoost: 407,
      createdAt: new Date('2023-09-12T10:00:00.000Z'),
    },
  });

  const kenji = await prisma.user.upsert({
    where: { email: 'kenji@truesee.demo' },
    update: {
      displayName: 'Kenji S.',
      username: 'kenjis',
      avatarUrl: AVATARS.kenji,
      isVerified: false,
    },
    create: {
      email: 'kenji@truesee.demo',
      passwordHash,
      displayName: 'Kenji S.',
      username: 'kenjis',
      avatarUrl: AVATARS.kenji,
      bio: 'City nights and long exposures.',
    },
  });

  const elena = await prisma.user.upsert({
    where: { email: 'elena@truesee.demo' },
    update: {
      displayName: 'Elena Rostova',
      username: 'elenar',
      avatarUrl: AVATARS.elena,
      isVerified: true,
    },
    create: {
      email: 'elena@truesee.demo',
      passwordHash,
      displayName: 'Elena Rostova',
      username: 'elenar',
      avatarUrl: AVATARS.elena,
      isVerified: true,
      bio: 'Documentary trails.',
    },
  });

  const wire = await prisma.user.upsert({
    where: { email: 'wire@truesee.demo' },
    update: {
      displayName: 'Global Wire Trends',
      username: 'globalwire',
      avatarUrl: AVATARS.wire,
      isVerified: false,
    },
    create: {
      email: 'wire@truesee.demo',
      passwordHash,
      displayName: 'Global Wire Trends',
      username: 'globalwire',
      avatarUrl: AVATARS.wire,
      bio: 'Breaking clips from the wire.',
    },
  });

  const sam = await prisma.user.upsert({
    where: { email: 'sam@truesee.demo' },
    update: {
      displayName: 'Sam Ortiz',
      username: 'samortiz',
      avatarUrl: AVATARS.sam,
    },
    create: {
      email: 'sam@truesee.demo',
      passwordHash,
      displayName: 'Sam Ortiz',
      username: 'samortiz',
      avatarUrl: AVATARS.sam,
    },
  });

  const leo = await prisma.user.upsert({
    where: { email: 'leo@truesee.demo' },
    update: {
      displayName: 'Leo Park',
      username: 'leopark',
      avatarUrl: AVATARS.leo,
    },
    create: {
      email: 'leo@truesee.demo',
      passwordHash,
      displayName: 'Leo Park',
      username: 'leopark',
      avatarUrl: AVATARS.leo,
    },
  });

  const alex = await prisma.user.upsert({
    where: { email: 'alex@truesee.demo' },
    update: {
      displayName: 'Alex Morales',
      username: 'alexm',
      avatarUrl: AVATARS.alex,
      bio: 'Product design & provenance UX.',
    },
    create: {
      email: 'alex@truesee.demo',
      passwordHash,
      displayName: 'Alex Morales',
      username: 'alexm',
      avatarUrl: AVATARS.alex,
      bio: 'Product design & provenance UX.',
    },
  });

  const sarah = await prisma.user.upsert({
    where: { email: 'sarah@truesee.demo' },
    update: {
      displayName: 'Sarah Jenkins',
      username: 'sarahj',
      avatarUrl: AVATARS.sarah,
      bio: 'Policy + synthetic media literacy.',
    },
    create: {
      email: 'sarah@truesee.demo',
      passwordHash,
      displayName: 'Sarah Jenkins',
      username: 'sarahj',
      avatarUrl: AVATARS.sarah,
      bio: 'Policy + synthetic media literacy.',
    },
  });

  const david = await prisma.user.upsert({
    where: { email: 'david@truesee.demo' },
    update: {
      displayName: 'David Kim',
      username: 'davidk',
      avatarUrl: AVATARS.david,
      bio: 'Field producer. Always on location.',
    },
    create: {
      email: 'david@truesee.demo',
      passwordHash,
      displayName: 'David Kim',
      username: 'davidk',
      avatarUrl: AVATARS.david,
      bio: 'Field producer. Always on location.',
    },
  });

  const users = [maya, kenji, elena, wire, sam, leo, alex, sarah, david];

  // Follow graph so feed feels social
  for (const follower of users) {
    for (const following of users) {
      if (follower.id === following.id) continue;
      await prisma.follow.upsert({
        where: {
          followerId_followingId: {
            followerId: follower.id,
            followingId: following.id,
          },
        },
        update: {},
        create: { followerId: follower.id, followingId: following.id },
      });
    }
  }

  // Clear prior demo posts from these authors so seed is idempotent-ish
  await prisma.post.deleteMany({
    where: { authorId: { in: users.map((u) => u.id) } },
  });

  console.log('Seeding demo posts…');

  const now = Date.now();

  const authentic = await prisma.post.create({
    data: {
      authorId: maya.id,
      text: 'Caught this right as the weather broke over the ridge.',
      visibility: 'PUBLIC',
      engagementBoostLikes: 1428,
      engagementBoostComments: 94,
      engagementBoostShares: 162,
      createdAt: new Date(now - 38 * 60 * 1000),
      media: {
        create: [{ mediaType: 'IMAGE', url: MEDIA.mountain }],
      },
    },
  });

  await prisma.post.create({
    data: {
      authorId: maya.id,
      text: 'Morning lighting through the Marin fog.',
      visibility: 'PUBLIC',
      engagementBoostLikes: 1428,
      engagementBoostComments: 94,
      engagementBoostShares: 162,
      createdAt: new Date(now - 2 * 60 * 60 * 1000),
      media: {
        create: [
          {
            mediaType: 'IMAGE',
            url: 'https://images.unsplash.com/photo-1501594907352-04cda38ebc29?w=1200&h=800&fit=crop',
          },
        ],
      },
    },
  });

  const synthetic = await prisma.post.create({
    data: {
      authorId: wire.id,
      text: 'Viral “press statement” clip circulating tonight — worth a careful watch.',
      visibility: 'PUBLIC',
      engagementBoostLikes: 1852,
      engagementBoostComments: 842,
      engagementBoostShares: 315,
      createdAt: new Date(now - 2 * 60 * 60 * 1000),
      media: {
        create: [{ mediaType: 'IMAGE', url: MEDIA.press }],
      },
    },
  });

  await prisma.post.create({
    data: {
      authorId: kenji.id,
      text: 'Blue hour over the skyline. Story frame from last night’s walk.',
      visibility: 'PUBLIC',
      engagementBoostLikes: 420,
      engagementBoostComments: 31,
      engagementBoostShares: 18,
      createdAt: new Date(now - 5 * 60 * 60 * 1000),
      media: {
        create: [{ mediaType: 'IMAGE', url: MEDIA.city }],
      },
    },
  });

  await prisma.post.create({
    data: {
      authorId: elena.id,
      text: 'Ridge trail before the fog rolled in.',
      visibility: 'PUBLIC',
      engagementBoostLikes: 688,
      engagementBoostComments: 44,
      engagementBoostShares: 29,
      createdAt: new Date(now - 9 * 60 * 60 * 1000),
      media: {
        create: [{ mediaType: 'IMAGE', url: MEDIA.trail }],
      },
    },
  });

  await prisma.post.create({
    data: {
      authorId: sam.id,
      text: 'Morning pour. Small rituals, real frames.',
      visibility: 'PUBLIC',
      engagementBoostLikes: 112,
      engagementBoostComments: 9,
      engagementBoostShares: 4,
      createdAt: new Date(now - 26 * 60 * 60 * 1000),
      media: {
        create: [{ mediaType: 'IMAGE', url: MEDIA.cafe }],
      },
    },
  });

  // Light real engagement on the two hero posts
  for (const u of [kenji, elena, sam, leo]) {
    await prisma.postLike.upsert({
      where: { postId_userId: { postId: authentic.id, userId: u.id } },
      update: {},
      create: { postId: authentic.id, userId: u.id },
    });
  }

  const kenjiComment = await prisma.postComment.create({
    data: {
      postId: authentic.id,
      userId: kenji.id,
      content:
        'The lighting on this is incredible. TrueSee provenance seal makes it even better knowing it’s 100% real capture.',
      createdAt: new Date(now - 24 * 60 * 1000),
    },
  });
  await prisma.postComment.create({
    data: {
      postId: authentic.id,
      userId: maya.id,
      parentId: kenjiComment.id,
      content: 'Thanks Kenji! Shot on the new attestation firmware.',
      createdAt: new Date(now - 18 * 60 * 1000),
    },
  });
  await prisma.postComment.create({
    data: {
      postId: authentic.id,
      userId: elena.id,
      content:
        'Hardware-attested frames like this are why I stay on TrueSee. No generative fill, just the ridge.',
      createdAt: new Date(now - 40 * 60 * 1000),
    },
  });
  await prisma.postComment.create({
    data: {
      postId: authentic.id,
      userId: leo.id,
      content: 'Adding this to my trusted landscape board.',
      createdAt: new Date(now - 55 * 60 * 1000),
    },
  });
  await prisma.postComment.create({
    data: {
      postId: synthetic.id,
      userId: elena.id,
      content: 'Glad TrueSee caught the warp. Sharing with caution.',
      createdAt: new Date(now - 90 * 60 * 1000),
    },
  });
  await prisma.postComment.create({
    data: {
      postId: synthetic.id,
      userId: kenji.id,
      content: 'Mouth region artifacts are obvious once you freeze-frame.',
      createdAt: new Date(now - 70 * 60 * 1000),
    },
  });
  await prisma.postShare.create({
    data: { postId: authentic.id, userId: leo.id },
  });

  // Follow graph for notification demos
  for (const follower of [kenji, elena, sam, leo]) {
    await prisma.follow.upsert({
      where: {
        followerId_followingId: {
          followerId: follower.id,
          followingId: maya.id,
        },
      },
      update: {},
      create: { followerId: follower.id, followingId: maya.id },
    });
  }

  // In-app notifications for Maya (demo inbox)
  console.log('Seeding demo notifications for maya@truesee.demo…');
  await prisma.notification.deleteMany({ where: { recipientId: maya.id } });
  await prisma.notification.createMany({
    data: [
      {
        recipientId: maya.id,
        actorId: kenji.id,
        type: 'LIKE',
        postId: authentic.id,
        createdAt: new Date(now - 5 * 60 * 1000),
        readAt: null,
      },
      {
        recipientId: maya.id,
        actorId: elena.id,
        type: 'COMMENT',
        postId: authentic.id,
        commentId: null,
        previewText: 'Incredible lighting! Pure optical depth.',
        createdAt: new Date(now - 32 * 60 * 1000),
        readAt: null,
      },
      {
        recipientId: maya.id,
        actorId: leo.id,
        type: 'SHARE',
        postId: authentic.id,
        createdAt: new Date(now - 3 * 60 * 60 * 1000),
        readAt: null,
      },
      {
        recipientId: maya.id,
        actorId: sam.id,
        type: 'FOLLOW',
        createdAt: new Date(now - 5 * 60 * 60 * 1000),
        readAt: new Date(now - 4 * 60 * 60 * 1000),
      },
      {
        recipientId: maya.id,
        actorId: wire.id,
        type: 'LIKE',
        postId: authentic.id,
        createdAt: new Date(now - 26 * 60 * 60 * 1000),
        readAt: new Date(now - 20 * 60 * 60 * 1000),
      },
      {
        recipientId: maya.id,
        actorId: kenji.id,
        type: 'COMMENT',
        postId: authentic.id,
        previewText:
          'The lighting on this is incredible. TrueSee provenance seal makes it even better.',
        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
        readAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
    ],
  });

  // Messenger: clear prior demo conversations that include these users, then reseed
  console.log('Seeding demo conversations & messages…');
  const demoUserIds = users.map((u) => u.id);
  const priorMemberships = await prisma.conversationMember.findMany({
    where: { userId: { in: demoUserIds } },
    select: { conversationId: true },
  });
  const priorConversationIds = [
    ...new Set(priorMemberships.map((m) => m.conversationId)),
  ];
  if (priorConversationIds.length > 0) {
    await prisma.conversation.deleteMany({
      where: { id: { in: priorConversationIds } },
    });
  }

  async function createDirectChat(params: {
    a: { id: string };
    b: { id: string };
    updatedAt: Date;
    aLastReadAt?: Date | null;
    bLastReadAt?: Date | null;
  }) {
    const key = directKey(params.a.id, params.b.id);
    return prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        directKey: key,
        createdById: params.a.id,
        createdAt: params.updatedAt,
        updatedAt: params.updatedAt,
        members: {
          create: [
            {
              userId: params.a.id,
              role: ConversationMemberRole.MEMBER,
              lastReadAt: params.aLastReadAt ?? null,
            },
            {
              userId: params.b.id,
              role: ConversationMemberRole.MEMBER,
              lastReadAt: params.bLastReadAt ?? null,
            },
          ],
        },
      },
    });
  }

  async function addText(params: {
    conversationId: string;
    senderId: string;
    body: string;
    createdAt: Date;
  }) {
    return prisma.message.create({
      data: {
        conversationId: params.conversationId,
        senderId: params.senderId,
        clientMessageId: randomUUID(),
        kind: MessageKind.TEXT,
        body: params.body,
        createdAt: params.createdAt,
        updatedAt: params.createdAt,
      },
    });
  }

  // Maya ↔ Alex — unread inbound (matches mockup “Are you free…”)
  const dmAlex = await createDirectChat({
    a: maya,
    b: alex,
    updatedAt: minutesAgo(now, 2),
    aLastReadAt: minutesAgo(now, 60),
    bLastReadAt: minutesAgo(now, 1),
  });
  await addText({
    conversationId: dmAlex.id,
    senderId: maya.id,
    body: 'Hey! Did you see the new TrueSee update?',
    createdAt: minutesAgo(now, 45),
  });
  const alexMsg = await addText({
    conversationId: dmAlex.id,
    senderId: alex.id,
    body: 'Are you free for a quick call about the deepfake report?',
    createdAt: minutesAgo(now, 2),
  });
  await prisma.messageDeliveryReceipt.create({
    data: {
      messageId: alexMsg.id,
      userId: maya.id,
      deliveredAt: minutesAgo(now, 2),
    },
  });

  // Maya ↔ Kenji — active thread with image (mockup chat)
  const dmKenji = await createDirectChat({
    a: maya,
    b: kenji,
    updatedAt: minutesAgo(now, 14),
    aLastReadAt: minutesAgo(now, 10),
    bLastReadAt: minutesAgo(now, 12),
  });
  await addText({
    conversationId: dmKenji.id,
    senderId: kenji.id,
    body: 'Hey Maya, did you see the analysis on that viral video?',
    createdAt: minutesAgo(now, 90),
  });
  await addText({
    conversationId: dmKenji.id,
    senderId: maya.id,
    body: "Yes! It's wild. TrueSee flagged it immediately.",
    createdAt: minutesAgo(now, 85),
  });
  const kenjiImage = await prisma.message.create({
    data: {
      conversationId: dmKenji.id,
      senderId: maya.id,
      clientMessageId: randomUUID(),
      kind: MessageKind.IMAGE,
      body: null,
      createdAt: minutesAgo(now, 80),
      updatedAt: minutesAgo(now, 80),
      media: {
        create: [
          {
            cloudinaryPublicId: 'demo/chat/press',
            secureUrl: MEDIA.press,
            resourceType: 'image',
            width: 1200,
            height: 800,
            sortOrder: 0,
          },
        ],
      },
    },
  });
  await addText({
    conversationId: dmKenji.id,
    senderId: kenji.id,
    body: 'Looks completely real though. Scary stuff.',
    createdAt: minutesAgo(now, 14),
  });
  await prisma.messageDeliveryReceipt.createMany({
    data: [
      {
        messageId: kenjiImage.id,
        userId: kenji.id,
        deliveredAt: minutesAgo(now, 79),
      },
    ],
  });
  await prisma.messageReadReceipt.createMany({
    data: [
      {
        messageId: kenjiImage.id,
        userId: kenji.id,
        readAt: minutesAgo(now, 70),
      },
    ],
  });

  // Maya ↔ Elena — Maya last sent (delivered)
  const dmElena = await createDirectChat({
    a: maya,
    b: elena,
    updatedAt: minutesAgo(now, 60),
    aLastReadAt: minutesAgo(now, 55),
    bLastReadAt: minutesAgo(now, 120),
  });
  await addText({
    conversationId: dmElena.id,
    senderId: elena.id,
    body: 'Trail photos from yesterday are up.',
    createdAt: minutesAgo(now, 180),
  });
  const elenaOut = await addText({
    conversationId: dmElena.id,
    senderId: maya.id,
    body: "I'll send the provenance report over shortly.",
    createdAt: minutesAgo(now, 60),
  });
  await prisma.messageDeliveryReceipt.create({
    data: {
      messageId: elenaOut.id,
      userId: elena.id,
      deliveredAt: minutesAgo(now, 59),
    },
  });

  // Maya ↔ Sarah
  const dmSarah = await createDirectChat({
    a: maya,
    b: sarah,
    updatedAt: minutesAgo(now, 24 * 60),
    aLastReadAt: minutesAgo(now, 20 * 60),
    bLastReadAt: minutesAgo(now, 20 * 60),
  });
  await addText({
    conversationId: dmSarah.id,
    senderId: maya.id,
    body: 'Thanks for the policy brief — sharing with the team.',
    createdAt: minutesAgo(now, 24 * 60),
  });

  // Maya ↔ David — short / sent
  const dmDavid = await createDirectChat({
    a: maya,
    b: david,
    updatedAt: minutesAgo(now, 2 * 24 * 60),
    aLastReadAt: minutesAgo(now, 2 * 24 * 60),
    bLastReadAt: null,
  });
  await addText({
    conversationId: dmDavid.id,
    senderId: maya.id,
    body: 'Landing tomorrow — can we sync on the field kit?',
    createdAt: minutesAgo(now, 2 * 24 * 60),
  });

  // Maya ↔ Sam
  const dmSam = await createDirectChat({
    a: maya,
    b: sam,
    updatedAt: minutesAgo(now, 3 * 24 * 60),
    aLastReadAt: minutesAgo(now, 3 * 24 * 60),
    bLastReadAt: minutesAgo(now, 3 * 24 * 60),
  });
  await addText({
    conversationId: dmSam.id,
    senderId: sam.id,
    body: 'Coffee next week? Want to walk through the feed redesign.',
    createdAt: minutesAgo(now, 3 * 24 * 60),
  });

  // Group: Provenance Desk (Maya owner + Kenji, Elena, Alex)
  const group = await prisma.conversation.create({
    data: {
      type: ConversationType.GROUP,
      title: 'Provenance Desk',
      createdById: maya.id,
      createdAt: minutesAgo(now, 6 * 60),
      updatedAt: minutesAgo(now, 30),
      members: {
        create: [
          {
            userId: maya.id,
            role: ConversationMemberRole.OWNER,
            lastReadAt: minutesAgo(now, 25),
          },
          {
            userId: kenji.id,
            role: ConversationMemberRole.MEMBER,
            lastReadAt: minutesAgo(now, 40),
          },
          {
            userId: elena.id,
            role: ConversationMemberRole.MEMBER,
            lastReadAt: minutesAgo(now, 35),
          },
          {
            userId: alex.id,
            role: ConversationMemberRole.MEMBER,
            lastReadAt: null,
          },
        ],
      },
    },
  });
  const groupIntro = await addText({
    conversationId: group.id,
    senderId: maya.id,
    body: 'Welcome to Provenance Desk — drop clips that need a second look.',
    createdAt: minutesAgo(now, 6 * 60),
  });
  await addText({
    conversationId: group.id,
    senderId: kenji.id,
    body: 'Got a suspect presser clip from this morning.',
    createdAt: minutesAgo(now, 5 * 60),
  });
  const groupLatest = await addText({
    conversationId: group.id,
    senderId: elena.id,
    body: 'Uploading the side-by-side stills now.',
    createdAt: minutesAgo(now, 30),
  });
  await prisma.messageReadReceipt.createMany({
    data: [
      {
        messageId: groupIntro.id,
        userId: kenji.id,
        readAt: minutesAgo(now, 5 * 60),
      },
      {
        messageId: groupIntro.id,
        userId: elena.id,
        readAt: minutesAgo(now, 5 * 60),
      },
      {
        messageId: groupLatest.id,
        userId: maya.id,
        readAt: minutesAgo(now, 25),
      },
    ],
  });

  // Bump conversation updatedAt to last message times (Prisma @updatedAt may have overwritten)
  for (const [id, at] of [
    [dmAlex.id, minutesAgo(now, 2)],
    [dmKenji.id, minutesAgo(now, 14)],
    [dmElena.id, minutesAgo(now, 60)],
    [dmSarah.id, minutesAgo(now, 24 * 60)],
    [dmDavid.id, minutesAgo(now, 2 * 24 * 60)],
    [dmSam.id, minutesAgo(now, 3 * 24 * 60)],
    [group.id, minutesAgo(now, 30)],
  ] as const) {
    await prisma.conversation.update({
      where: { id },
      data: { updatedAt: at },
    });
  }

  console.log('Demo seed complete.');
  console.log('  Login any demo user with password: Demo1234');
  console.log(
    '  e.g. maya@truesee.demo / kenji@truesee.demo / alex@truesee.demo',
  );
  console.log('  Notifications + Messenger demo: sign in as maya@truesee.demo');
  console.log(
    '  Messenger peers: alex, kenji, elena, sarah, david, sam + group “Provenance Desk”',
  );

  await prisma.$disconnect();
}

main().catch(async (err: unknown) => {
  console.error(err);
  process.exit(1);
});
