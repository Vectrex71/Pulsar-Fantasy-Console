# PULSAR BBS Security Specification

## Access Model (Approved)
- **Public Read**: Anyone (including signed-out guests) can read `bbs_profiles`, `bbs_threads`, `bbs_threads/{threadId}/replies`, and `bbs_shoutbox`. None of these collections store PII (`email`, `phone`, `address`).
- **Authenticated + Verified Write**: Creating threads, replies, shoutbox messages, and editing one's own profile requires `request.auth != null && request.auth.token.email_verified == true`.
- **SysOp / Admin**: Verified runtime owner email (`hj.wuethrich@gmail.com` with `email_verified == true`) or a document in `/bbs_admins/{uid}`.

## Data Invariants
1. `bbs_profiles/{uid}` never contains `email`, `role`, or `isAdmin`; `uid` equals doc ID and `request.auth.uid`.
2. `bbs_threads/{threadId}` has `authorUid == request.auth.uid`, `pinned == false` and `locked == false` for non-admins, and `category == 'news'` is restricted to SysOp/Admin.
3. Replies in `bbs_threads/{threadId}/replies/{replyId}` can only be created when the parent thread exists and `locked == false`, atomically updating the parent's `replyCount` (+1), `lastReplyId`, and `lastActivityAt` (`request.time`).
4. Shoutbox messages in `bbs_shoutbox/{msgId}` are capped at 240 characters, contain no arbitrary fields, and stamp `createdAt == request.time`.
5. Avatar data URLs are strictly empty or `data:image/png;base64,...` with `size() <= 8192`.
6. Document IDs match `^[a-zA-Z0-9_\-]+$` with `size() <= 128`.
7. `createdAt` is immutable on all updates; `updatedAt` and `lastActivityAt` must equal `request.time`.

## The "Dirty Dozen" Attack Payloads
1. **Unverified email write**: Create `bbs_threads/t1` with `email_verified: false` -> DENIED.
2. **Shadow field injection**: Create `bbs_profiles/u1` with extra `isAdmin: true` -> DENIED (`hasOnly`).
3. **PII injection into profile**: Create `bbs_profiles/u1` with `email: "a@b.com"` -> DENIED (`hasOnly`).
4. **Identity spoofing**: Create `bbs_threads/t1` with `authorUid: "someone_else"` -> DENIED.
5. **Non-admin News post**: Create `bbs_threads/t1` with `category: "news"` as normal user -> DENIED.
6. **Non-admin pin/lock**: Update `bbs_threads/t1` setting `pinned: true` as author -> DENIED.
7. **Reply to locked thread**: Create `bbs_threads/t1/replies/r1` when `t1.locked == true` -> DENIED.
8. **Orphan reply without parent bump**: Create `bbs_threads/t1/replies/r1` without updating `t1.replyCount` / `t1.lastReplyId` -> DENIED (`getAfter`).
9. **Timestamp spoofing**: Create `bbs_shoutbox/m1` with client-chosen past/future `createdAt` -> DENIED (`== request.time`).
10. **Oversized avatar / non-PNG**: Update `bbs_profiles/u1` with `avatarDataUrl: "https://evil.test/x.svg"` or > 8192 chars -> DENIED.
11. **ID poisoning**: Create `bbs_threads/<150-char junk>` -> DENIED (`isValidId`).
12. **Admin spoofing via unverified email**: Access `isAdmin()` with `email: "hj.wuethrich@gmail.com"` and `email_verified: false` -> DENIED.
