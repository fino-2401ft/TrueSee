# Mobile UI Contract: Messenger

**Feature**: `specs/006-messenger-group-chat` | **Date**: 2026-12-03  
**Mockup reference**: owner conversation list + 1-1 thread screens.

## Routes

| Route | Purpose |
| --- | --- |
| `/(app)/messenger` | Conversation list (BottomNav Messages) |
| `/(app)/messenger/[id]` | Chat thread (direct or group) |
| `/(app)/messenger/new` | Start direct chat (eligible follow-edge peers) |
| `/(app)/messenger/new-group` | Create group (name + ≥2 others) |

## Bottom navigation

- Messages tab → `/(app)/messenger`; active when list or nested messenger routes focused.

## Conversation list

### Chrome

- Brand / header consistent with app shell.
- Search field placeholder: **Search conversation**.
- Optional horizontal recent/eligible people row (openable direct chats).
- FAB or primary control → new chat / new group.

### Row anatomy

| Element | Behavior |
| --- | --- |
| Avatar | Peer avatar or group image/initials |
| Title | Peer display name/username or group title |
| Preview | Last message text or “Photo” / “Video”; unread → bolder |
| Time | Relative |
| Unread | Badge / emphasis when `unreadCount > 0` |

### Interactions

1. Tap row → open `messenger/[id]`; call mark-read (REST and/or socket join); badge clears.
2. Search filters local/remote by title/peer name; empty query restores list.
3. Empty state → CTA to start eligible chat.
4. Pull-to-refresh; cursor pagination on end reached.

## Chat thread

### Chrome

- Back → list.
- Title: peer or group name; optional presence cue (omit if unknown — do not fake online).
- Call / video icons: **disabled** or “coming soon” (no LiveKit).

### Body

- Chronological bubbles: received left, sent right.
- Date separators.
- Sender statuses on own bubbles: sending / sent / delivered / read / failed.
- Group: tap or footer for **Read by N of M** (+ names when available).
- Failed: retry control.

### Composer

- Placeholder: **Message…**
- Attachment → image/video picker; reject video &gt; 30s before enqueue.
- Thumbs-up → send text message with 👍 via normal send path.
- Emoji picker may be stubbed.

### Offline

- Cached history readable.
- Outbound text enqueued with **sending**; survives kill; syncs on reconnect once.
- Group admin screens require connectivity (disable with reason).

## New direct chat

- Candidate list: users with follow edge either way; exclude self; exclude if needed.
- Selecting peer → create/reuse DIRECT → open thread.
- Ineligible users not offered (or create returns clear error).

## New group

- Title required.
- Multi-select members; create enabled only when total including self ≥ 3.
- Success → open group thread; creator is owner.

## Accessibility / quality

- English copy aligned with mockup labels.
- No crash on stub call buttons.
- Per-account SQLite partition (no cross-user pending leak).
