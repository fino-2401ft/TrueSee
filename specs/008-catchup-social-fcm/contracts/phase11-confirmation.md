# Phase 11 Confirmation Script — Offline 1-1 Chat

**Purpose**: Formally confirm Roadmap Phase 11 exit criteria (gate debt from early calls).  
**Baseline**: Messenger feature `006` offline queue (`local_message` + `sync_queue` + NetInfo flush).  
**Rule**: Mark Phase 11 confirmed only when every row is PASS (after remediations if needed). Record results in a phase report under this feature directory.

## Prerequisites

- Two demo accounts (A, B) with a follow relationship and an existing DIRECT conversation.
- Dev client on a real or emulator device; ability to toggle airplane mode / disable network.
- Backend reachable when online.

## Checklist

| # | Exit criterion | Steps | Pass? |
| --- | --- | --- | --- |
| 1 | Offline text send appears immediately | Open DM online (cache history) → go offline → send text → see pending bubble immediately | |
| 2 | Force-close survival | With pending outbound → force-stop app → relaunch offline → pending still present | |
| 3 | Auto-sync without re-tap | Restore network → pending becomes sent without tapping send again | |
| 4 | No duplicate on retry | Induce lost response / retry → server has exactly one message for that `clientMessageId` | |
| 5 | Catch-up after reconnect | While A offline, B sends online → A reconnects → B’s messages appear | |
| 6 | Account isolation | A has pending → logout/login as B on same device → B does not see A’s queue | |
| 7 | Media pending retention | Offline image or ≤30 s video send → local file kept until success or user-handled failure; &gt;30 s rejected before queue | |

## Recording

When all PASS:

1. Write `specs/008-catchup-social-fcm/phase11-confirmation-report.md` with date, device(s), PASS table, remediations (if any).
2. Note in ARCHITECTURE / phase notes that Phase 11 is owner-confirmed and early calls gate debt is cleared.

If any FAIL: remediate in this feature, re-run failing rows, then record.
