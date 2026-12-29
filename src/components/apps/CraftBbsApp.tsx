import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Trash2,
  Unlock,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { CraftTheme, ProjectAsset } from '../../types/craft';
import { getAppColorIdentity } from '../../lib/appColorIdentity';
import { auth, testConnection } from '../../lib/firebase';
import {
  BBS_CATEGORIES,
  BBS_CONSTRAINTS,
  checkBbsAdminDoc,
  createBbsReplyAtomic,
  createBbsThread,
  deleteBbsReply,
  deleteBbsThread,
  deleteShoutMessage,
  fetchBbsProfile,
  fetchBbsThreads,
  formatBbsTimestamp,
  isBbsAdminUser,
  moderateBbsThread,
  postShoutMessage,
  subscribeShoutbox,
  subscribeThreadReplies,
  updateBbsReplyContent,
  updateBbsThreadContent,
  wasBbsItemEdited,
  type BbsCategory,
  type BbsProfile,
  type BbsReply,
  type BbsShoutMessage,
  type BbsThread,
} from '../../lib/bbs';
import { BbsAvatar } from './bbs/BbsAvatar';
import { BbsAuthModal } from './bbs/BbsAuthModal';
import { BbsProfilePanel } from './bbs/BbsProfilePanel';
import { BbsCodeInsertButton, BbsRichBody } from './bbs/BbsRichBody';
import type { PulsarBlockSnippetPayload } from './blocks/blockSnippetCodec';

interface CraftBbsAppProps {
  theme: CraftTheme;
  projectAssets: ProjectAsset[];
  onInsertBlockSnippet?: (snippet: PulsarBlockSnippetPayload) => void;
  onNotify: (msg: string) => void;
}

type BbsTab = 'forum' | 'shoutbox' | 'profile';

export function CraftBbsApp({
  theme,
  projectAssets,
  onInsertBlockSnippet,
  onNotify,
}: CraftBbsAppProps) {
  const bbsIdentity = getAppColorIdentity('craft-bbs', theme);
  const [activeTab, setActiveTab] = useState<BbsTab>('forum');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [extraAdmin, setExtraAdmin] = useState(false);
  const [profile, setProfile] = useState<BbsProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Forum state
  const [threads, setThreads] = useState<BbsThread[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [threadsError, setThreadsError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BbsCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [replies, setReplies] = useState<BbsReply[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  // New Thread modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<BbsCategory>('help');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [composerBusy, setComposerBusy] = useState(false);
  const [composerError, setComposerError] = useState('');

  // Edit & inline delete confirmation state
  const [editingThread, setEditingThread] = useState(false);
  const [editThreadTitle, setEditThreadTitle] = useState('');
  const [editThreadBody, setEditThreadBody] = useState('');
  const [editThreadBusy, setEditThreadBusy] = useState(false);
  const [confirmDeleteThread, setConfirmDeleteThread] = useState(false);

  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [editReplyBody, setEditReplyBody] = useState('');
  const [editReplyBusy, setEditReplyBusy] = useState(false);
  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState<string | null>(null);

  const [confirmDeleteShoutId, setConfirmDeleteShoutId] = useState<string | null>(null);

  // Shoutbox state
  const [shouts, setShouts] = useState<BbsShoutMessage[]>([]);
  const [shoutText, setShoutText] = useState('');
  const [shoutBusy, setShoutBusy] = useState(false);
  const [shoutCooldownUntil, setShoutCooldownUntil] = useState(0);
  const shoutListRef = useRef<HTMLDivElement>(null);

  // Member inspector modal
  const [inspectedProfile, setInspectedProfile] = useState<{
    name: string;
    avatar: string;
    bio: string;
    loading: boolean;
  } | null>(null);

  const isAdmin = useMemo(() => isBbsAdminUser(user, extraAdmin), [user, extraAdmin]);
  const canWrite = Boolean(user && user.emailVerified);
  const effectiveNickname = profile?.nickname || user?.displayName || '';
  const effectiveAvatar = profile?.avatarDataUrl || '';

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) ?? null,
    [threads, selectedThreadId]
  );

  // Initial connection check & Auth subscription
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        const [loadedProfile, hasAdminDoc] = await Promise.all([
          fetchBbsProfile(nextUser.uid).catch(() => null),
          checkBbsAdminDoc(nextUser.uid),
        ]);
        setProfile(loadedProfile);
        setExtraAdmin(hasAdminDoc);
      } else {
        setProfile(null);
        setExtraAdmin(false);
      }
    });
    return unsub;
  }, []);

  const loadThreads = useCallback(async () => {
    setThreadsLoading(true);
    setThreadsError('');
    try {
      const list = await fetchBbsThreads();
      setThreads(list);
    } catch (err) {
      setThreadsError(
        err instanceof Error ? err.message : 'Failed to load threads.'
      );
    } finally {
      setThreadsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  // Live replies only when a thread is actively open
  useEffect(() => {
    setEditingThread(false);
    setConfirmDeleteThread(false);
    setEditingReplyId(null);
    setConfirmDeleteReplyId(null);
    if (!selectedThreadId) {
      setReplies([]);
      return;
    }
    const unsub = subscribeThreadReplies(selectedThreadId, setReplies, () => {
      onNotify('Failed to sync replies.');
    });
    return unsub;
  }, [selectedThreadId, onNotify]);

  // Live shoutbox only while Shoutbox tab is open (quota efficient)
  useEffect(() => {
    if (activeTab !== 'shoutbox') return;
    const unsub = subscribeShoutbox(setShouts, () => {
      onNotify('Shoutbox stream interrupted.');
    });
    return unsub;
  }, [activeTab, onNotify]);

  useEffect(() => {
    if (activeTab === 'shoutbox' && shoutListRef.current) {
      shoutListRef.current.scrollTop = shoutListRef.current.scrollHeight;
    }
  }, [shouts.length, activeTab]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (selectedCategory !== 'all' && t.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q) ||
        t.authorName.toLowerCase().includes(q)
      );
    });
  }, [threads, selectedCategory, searchQuery]);

  const ensureWriteReady = (): boolean => {
    if (!user) {
      setAuthModalOpen(true);
      return false;
    }
    if (!user.emailVerified) {
      onNotify('Please verify your email address first.');
      return false;
    }
    if (effectiveNickname.trim().length < BBS_CONSTRAINTS.nicknameMin) {
      setActiveTab('profile');
      onNotify('Please set your nickname in your profile first.');
      return false;
    }
    return true;
  };

  const handleInspectMember = async (uid: string, fallbackName: string, fallbackAvatar: string) => {
    setInspectedProfile({ name: fallbackName, avatar: fallbackAvatar, bio: '', loading: true });
    try {
      const p = await fetchBbsProfile(uid);
      setInspectedProfile({
        name: p?.nickname || fallbackName,
        avatar: p?.avatarDataUrl || fallbackAvatar,
        bio: p?.bio || '',
        loading: false,
      });
    } catch {
      setInspectedProfile({ name: fallbackName, avatar: fallbackAvatar, bio: '', loading: false });
    }
  };

  const handleCreateThread = async (e: FormEvent) => {
    e.preventDefault();
    if (!ensureWriteReady()) return;
    setComposerError('');
    setComposerBusy(true);
    try {
      const id = await createBbsThread({
        category: newCategory,
        title: newTitle,
        body: newBody,
        authorName: effectiveNickname,
        authorAvatar: effectiveAvatar,
      });
      setNewTitle('');
      setNewBody('');
      setComposerOpen(false);
      await loadThreads();
      setSelectedThreadId(id);
      onNotify('Thread posted.');
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not create thread.');
    } finally {
      setComposerBusy(false);
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !ensureWriteReady()) return;
    setReplyBusy(true);
    try {
      await createBbsReplyAtomic({
        thread: selectedThread,
        body: replyText,
        authorName: effectiveNickname,
        authorAvatar: effectiveAvatar,
      });
      setReplyText('');
      await loadThreads();
      onNotify('Reply posted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to post reply.');
    } finally {
      setReplyBusy(false);
    }
  };

  const handleStartEditThread = () => {
    if (!selectedThread) return;
    setEditThreadTitle(selectedThread.title);
    setEditThreadBody(selectedThread.body);
    setConfirmDeleteThread(false);
    setEditingThread(true);
  };

  const handleSaveThreadEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedThread) return;
    setEditThreadBusy(true);
    try {
      await updateBbsThreadContent(selectedThread.id, editThreadTitle, editThreadBody);
      setEditingThread(false);
      await loadThreads();
      onNotify('Thread updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update thread.');
    } finally {
      setEditThreadBusy(false);
    }
  };

  const handleStartEditReply = (rep: BbsReply) => {
    setEditingReplyId(rep.id);
    setEditReplyBody(rep.body);
    setConfirmDeleteReplyId(null);
  };

  const handleSaveReplyEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !editingReplyId) return;
    setEditReplyBusy(true);
    try {
      await updateBbsReplyContent(selectedThread.id, editingReplyId, editReplyBody);
      setEditingReplyId(null);
      setEditReplyBody('');
      onNotify('Reply updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update reply.');
    } finally {
      setEditReplyBusy(false);
    }
  };

  const handleSendShout = async (e: FormEvent) => {
    e.preventDefault();
    if (!ensureWriteReady()) return;
    if (Date.now() < shoutCooldownUntil) return;
    setShoutBusy(true);
    try {
      await postShoutMessage({
        text: shoutText,
        authorName: effectiveNickname,
        authorAvatar: effectiveAvatar,
      });
      setShoutText('');
      setShoutCooldownUntil(Date.now() + BBS_CONSTRAINTS.shoutCooldownMs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Message failed.');
    } finally {
      setShoutBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await reload(auth.currentUser);
      setUser(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        onNotify('Email verified! You can now post.');
        const p = await fetchBbsProfile(auth.currentUser.uid).catch(() => null);
        setProfile(p);
      } else {
        onNotify('Not verified yet. Please check your inbox.');
      }
    } catch {
      onNotify('Could not refresh verification status.');
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      onNotify('Verification email sent again.');
    } catch {
      onNotify('Please wait a moment before resending.');
    }
  };

  const getCategoryMeta = (id: BbsCategory) =>
    BBS_CATEGORIES.find((c) => c.id === id) ?? BBS_CATEGORIES[1];

  return (
    <div className="relative flex h-full flex-col bg-[var(--craft-surface)] text-[var(--craft-text)] overflow-hidden">
      {/* Top BBS Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--craft-ink-border)] bg-[var(--craft-topbar)] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('forum')}
            className={`${
              activeTab === 'forum' ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn'
            } flex items-center gap-1 px-2.5 py-1 font-pixel text-[9px] font-bold cursor-pointer`}
          >
            <MessageSquare size={11} />
            <span>FORUM</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('shoutbox')}
            className={`${
              activeTab === 'shoutbox' ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn'
            } flex items-center gap-1 px-2.5 py-1 font-pixel text-[9px] font-bold cursor-pointer`}
          >
            <Send size={11} />
            <span>SHOUTBOX</span>
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`${
                activeTab === 'profile' ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn'
              } flex items-center gap-1 px-2.5 py-1 font-pixel text-[9px] font-bold cursor-pointer`}
            >
              <UserIcon size={11} />
              <span>PROFILE</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!authReady ? (
            <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">...</span>
          ) : user ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                title="Edit profile"
              >
                <BbsAvatar src={effectiveAvatar} name={effectiveNickname || '?'} size={20} />
                <span className="font-mono-tech text-[11px] font-bold max-w-[110px] truncate">
                  {effectiveNickname || 'Profile'}
                </span>
                {isAdmin && (
                  <span className="inline-flex items-center gap-0.5 border border-[var(--craft-ink-border)] bg-[#D97706] px-1 py-0.2 font-pixel text-[7px] font-bold text-white">
                    <Shield size={8} />
                    SYSOP
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOut(auth);
                  if (activeTab === 'profile') setActiveTab('forum');
                  onNotify('Signed out.');
                }}
                title="Sign out"
                aria-label="Sign out"
                className="neu-btn flex h-6 w-6 items-center justify-center cursor-pointer"
              >
                <LogOut size={11} />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="neu-btn flex items-center gap-1.5 px-2.5 py-1 font-pixel text-[9px] font-bold text-[var(--craft-accent)] cursor-pointer"
            >
              <LogIn size={11} />
              <span>SIGN IN</span>
            </button>
          )}
        </div>
      </div>

      {/* Email Verification Gate Banner */}
      {user && !user.emailVerified && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-ink-border)] bg-[#D97706]/15 px-3 py-1.5 font-mono-tech text-[10px]">
          <span>
            Please verify your email address to post messages or save your profile.
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleResendVerification}
              className="neu-btn px-2 py-0.5 text-[10px] font-bold cursor-pointer"
            >
              Resend
            </button>
            <button
              type="button"
              onClick={handleRefreshVerification}
              className="neu-btn px-2 py-0.5 text-[10px] font-bold text-[var(--craft-accent)] cursor-pointer"
            >
              Check Status
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="craft-scroll min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'profile' && user ? (
          <BbsProfilePanel
            user={user}
            profile={profile}
            projectAssets={projectAssets}
            onSaved={(saved) => setProfile(saved)}
            onNotify={onNotify}
          />
        ) : activeTab === 'shoutbox' ? (
          <div className="flex h-full min-h-0 flex-col">
            <div ref={shoutListRef} className="craft-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              {shouts.length === 0 ? (
                <div className="neu-inset-sm p-4 text-center font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                  No messages in the shoutbox yet. Say hello!
                </div>
              ) : (
                shouts.map((msg) => (
                  <div
                    key={msg.id}
                    className="neu-inset-sm flex items-start gap-2 px-2.5 py-1.5 font-mono-tech text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void handleInspectMember(msg.authorUid, msg.authorName, msg.authorAvatar)
                      }
                      className="cursor-pointer shrink-0 pt-0.5"
                    >
                      <BbsAvatar src={msg.authorAvatar} name={msg.authorName} size={20} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleInspectMember(
                              msg.authorUid,
                              msg.authorName,
                              msg.authorAvatar
                            )
                          }
                          className="font-bold text-[var(--craft-accent)] hover:underline cursor-pointer"
                        >
                          {msg.authorName}
                        </button>
                        <span className="text-[9px] text-[var(--craft-text-muted)]">
                          {formatBbsTimestamp(msg.createdAt)}
                        </span>
                      </div>
                      <p className="break-words text-[var(--craft-text)]">{msg.text}</p>
                    </div>
                    {canWrite && (user?.uid === msg.authorUid || isAdmin) && (
                      confirmDeleteShoutId === msg.id ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteShoutId(null);
                              void deleteShoutMessage(msg.id).catch(() =>
                                onNotify('Could not delete message.')
                              );
                            }}
                            aria-label="Confirm delete"
                            title="Confirm delete"
                            className="border border-[var(--craft-danger)] bg-[var(--craft-danger)] px-1 py-0.5 font-pixel text-[7px] text-white cursor-pointer"
                          >
                            DEL
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteShoutId(null)}
                            aria-label="Cancel delete"
                            title="Cancel"
                            className="text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer p-0.5"
                          >
                            <X size={11} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteShoutId(msg.id)}
                          aria-label="Delete message"
                          title="Delete message"
                          className="text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer p-0.5"
                        >
                          <Trash2 size={11} />
                        </button>
                      )
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSendShout}
              className="flex items-center gap-2 border-t-2 border-[var(--craft-ink-border)] bg-[var(--craft-topbar)] p-2"
            >
              <input
                type="text"
                value={shoutText}
                onChange={(e) => setShoutText(e.target.value)}
                maxLength={BBS_CONSTRAINTS.shoutMax}
                placeholder={
                  user
                    ? 'Quick message to the PULSAR community...'
                    : 'Read-only mode — Sign in to chat'
                }
                disabled={!user || !user.emailVerified}
                className="neu-inset-sm flex-1 px-2.5 py-1.5 font-mono-tech text-[11px] text-[var(--craft-text)] outline-none disabled:opacity-60"
              />
              {user ? (
                <button
                  type="submit"
                  disabled={shoutBusy || !shoutText.trim() || !user.emailVerified}
                  className="neu-btn flex items-center gap-1 px-3 py-1.5 font-pixel text-[9px] font-bold text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
                >
                  <Send size={11} />
                  <span>SEND</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="neu-btn flex items-center gap-1 px-3 py-1.5 font-pixel text-[9px] font-bold text-[var(--craft-accent)] cursor-pointer"
                >
                  <LogIn size={11} />
                  <span>SIGN IN</span>
                </button>
              )}
            </form>
          </div>
        ) : selectedThread ? (
          /* Thread Detail View */
          <div className="flex flex-col gap-3 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedThreadId(null)}
                className="neu-btn flex items-center gap-1 px-2.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
              >
                <ArrowLeft size={12} />
                <span>Back to Threads</span>
              </button>

              <div className="flex items-center gap-1.5">
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void moderateBbsThread(selectedThread.id, {
                          pinned: !selectedThread.pinned,
                        }).then(loadThreads)
                      }
                      className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] cursor-pointer"
                      title={selectedThread.pinned ? 'Unpin' : 'Pin'}
                    >
                      <Pin size={11} />
                      <span>{selectedThread.pinned ? 'Unpin' : 'Pin'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void moderateBbsThread(selectedThread.id, {
                          locked: !selectedThread.locked,
                        }).then(loadThreads)
                      }
                      className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] cursor-pointer"
                      title={selectedThread.locked ? 'Unlock' : 'Lock'}
                    >
                      {selectedThread.locked ? <Unlock size={11} /> : <Lock size={11} />}
                      <span>{selectedThread.locked ? 'Unlock' : 'Lock'}</span>
                    </button>
                  </>
                )}
                {canWrite &&
                  (isAdmin || (user?.uid === selectedThread.authorUid && !selectedThread.locked)) &&
                  !editingThread && (
                    <button
                      type="button"
                      onClick={handleStartEditThread}
                      className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] cursor-pointer"
                    >
                      <Pencil size={11} />
                      <span>Edit</span>
                    </button>
                  )}
                {canWrite && (user?.uid === selectedThread.authorUid || isAdmin) && (
                  confirmDeleteThread ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteThread(false);
                          void deleteBbsThread(selectedThread.id).then(async () => {
                            setSelectedThreadId(null);
                            await loadThreads();
                            onNotify('Thread deleted.');
                          });
                        }}
                        className="border border-[var(--craft-danger)] bg-[var(--craft-danger)] px-2 py-1 font-mono-tech text-[10px] font-bold text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteThread(false)}
                        className="neu-btn px-2 py-1 font-mono-tech text-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteThread(true)}
                      className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] text-[var(--craft-danger)] cursor-pointer"
                    >
                      <Trash2 size={11} />
                      <span>Delete</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Opening Post */}
            <article className="neu-inset-sm space-y-2.5 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  style={{ backgroundColor: getCategoryMeta(selectedThread.category).accent }}
                  className="px-1.5 py-0.5 font-pixel text-[8px] font-bold text-white"
                >
                  {getCategoryMeta(selectedThread.category).shortLabel}
                </span>
                {selectedThread.pinned && (
                  <span className="inline-flex items-center gap-0.5 font-pixel text-[8px] text-[#D97706]">
                    <Pin size={9} /> PINNED
                  </span>
                )}
                {selectedThread.locked && (
                  <span className="inline-flex items-center gap-0.5 font-pixel text-[8px] text-[var(--craft-danger)]">
                    <Lock size={9} /> LOCKED
                  </span>
                )}
              </div>
              {editingThread ? (
                <form onSubmit={handleSaveThreadEdit} className="space-y-2.5 pt-1">
                  <input
                    type="text"
                    value={editThreadTitle}
                    onChange={(e) => setEditThreadTitle(e.target.value)}
                    minLength={BBS_CONSTRAINTS.titleMin}
                    maxLength={BBS_CONSTRAINTS.titleMax}
                    required
                    className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] font-bold text-[var(--craft-text)] outline-none"
                  />
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                        Tip: wrap snippets in ``` for code blocks
                      </span>
                      <BbsCodeInsertButton
                        onInsert={(snip) => setEditThreadBody((prev) => `${prev}${snip}`)}
                      />
                    </div>
                    <textarea
                      value={editThreadBody}
                      onChange={(e) => setEditThreadBody(e.target.value)}
                      minLength={BBS_CONSTRAINTS.bodyMin}
                      maxLength={BBS_CONSTRAINTS.bodyMax}
                      rows={6}
                      required
                      className="neu-inset-sm w-full resize-y px-2.5 py-2 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingThread(false)}
                      className="neu-btn px-2.5 py-1 font-pixel text-[8.5px] font-bold cursor-pointer"
                    >
                      CANCEL
                    </button>
                    <button
                      type="submit"
                      disabled={editThreadBusy}
                      className="neu-btn inline-flex items-center gap-1 px-2.5 py-1 font-pixel text-[8.5px] font-bold text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
                    >
                      <Check size={11} />
                      <span>{editThreadBusy ? 'SAVING...' : 'SAVE'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <h2 className="font-pixel text-[12px] font-bold leading-snug text-[var(--craft-text)]">
                    {selectedThread.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 border-b border-[var(--craft-divider)] pb-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleInspectMember(
                          selectedThread.authorUid,
                          selectedThread.authorName,
                          selectedThread.authorAvatar
                        )
                      }
                      className="flex items-center gap-2 cursor-pointer hover:underline"
                    >
                      <BbsAvatar
                        src={selectedThread.authorAvatar}
                        name={selectedThread.authorName}
                        size={32}
                      />
                      <span className="font-mono-tech text-[11px] font-bold text-[var(--craft-accent)]">
                        {selectedThread.authorName}
                      </span>
                    </button>
                    <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                      · {formatBbsTimestamp(selectedThread.createdAt)}
                    </span>
                    {wasBbsItemEdited(selectedThread.createdAt, selectedThread.updatedAt) && (
                      <span className="font-mono-tech text-[9.5px] italic text-[var(--craft-text-muted)]">
                        (edited)
                      </span>
                    )}
                  </div>
                  <BbsRichBody
                    text={selectedThread.body}
                    onInsertBlockSnippet={onInsertBlockSnippet}
                  />
                </>
              )}
            </article>

            {/* Replies */}
            <div className="space-y-2">
              <p className="font-pixel text-[9px] font-bold text-[var(--craft-text-muted)]">
                REPLIES ({replies.length})
              </p>
              {replies.map((rep) => (
                <div key={rep.id} className="neu-inset-sm flex items-start gap-2.5 p-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      void handleInspectMember(rep.authorUid, rep.authorName, rep.authorAvatar)
                    }
                    className="cursor-pointer shrink-0"
                  >
                    <BbsAvatar src={rep.authorAvatar} name={rep.authorName} size={32} />
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleInspectMember(
                              rep.authorUid,
                              rep.authorName,
                              rep.authorAvatar
                            )
                          }
                          className="font-mono-tech text-[11px] font-bold text-[var(--craft-accent)] hover:underline cursor-pointer"
                        >
                          {rep.authorName}
                        </button>
                        <span className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
                          {formatBbsTimestamp(rep.createdAt)}
                        </span>
                        {wasBbsItemEdited(rep.createdAt, rep.updatedAt) && (
                          <span className="font-mono-tech text-[9px] italic text-[var(--craft-text-muted)]">
                            (edited)
                          </span>
                        )}
                      </div>
                      {canWrite && (user?.uid === rep.authorUid || isAdmin) && (
                        <div className="flex items-center gap-1.5">
                          {(isAdmin || (user?.uid === rep.authorUid && !selectedThread.locked)) &&
                            editingReplyId !== rep.id && (
                              <button
                                type="button"
                                onClick={() => handleStartEditReply(rep)}
                                aria-label="Edit reply"
                                title="Edit reply"
                                className="text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] cursor-pointer"
                              >
                                <Pencil size={11} />
                              </button>
                            )}
                          {confirmDeleteReplyId === rep.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteReplyId(null);
                                  void deleteBbsReply(selectedThread.id, rep.id).then(() =>
                                    onNotify('Reply deleted.')
                                  );
                                }}
                                className="border border-[var(--craft-danger)] bg-[var(--craft-danger)] px-1.5 py-0.5 font-pixel text-[7px] text-white cursor-pointer"
                              >
                                DEL
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReplyId(null)}
                                className="text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                                aria-label="Cancel delete"
                              >
                                <X size={11} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReplyId(rep.id)}
                              aria-label="Delete reply"
                              title="Delete reply"
                              className="text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {editingReplyId === rep.id ? (
                      <form onSubmit={handleSaveReplyEdit} className="space-y-1.5 pt-1">
                        <div className="flex justify-end">
                          <BbsCodeInsertButton
                            onInsert={(snip) => setEditReplyBody((prev) => `${prev}${snip}`)}
                          />
                        </div>
                        <textarea
                          value={editReplyBody}
                          onChange={(e) => setEditReplyBody(e.target.value)}
                          maxLength={BBS_CONSTRAINTS.replyMax}
                          rows={4}
                          required
                          className="neu-inset-sm w-full resize-y px-2 py-1.5 font-mono-tech text-[11.5px] text-[var(--craft-text)] outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingReplyId(null)}
                            className="neu-btn px-2 py-0.5 font-pixel text-[8px] font-bold cursor-pointer"
                          >
                            CANCEL
                          </button>
                          <button
                            type="submit"
                            disabled={editReplyBusy || !editReplyBody.trim()}
                            className="neu-btn inline-flex items-center gap-1 px-2 py-0.5 font-pixel text-[8px] font-bold text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
                          >
                            <Check size={10} />
                            <span>{editReplyBusy ? '...' : 'SAVE'}</span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <BbsRichBody
                        text={rep.body}
                        compact
                        onInsertBlockSnippet={onInsertBlockSnippet}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Reply Composer */}
            {selectedThread.locked ? (
              <div className="neu-inset-sm p-2.5 text-center font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                This thread is locked.
              </div>
            ) : (
              <form onSubmit={handleSendReply} className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                    Tip: wrap code in ``` blocks
                  </span>
                  <BbsCodeInsertButton
                    disabled={!user || !user.emailVerified}
                    onInsert={(snip) => setReplyText((prev) => `${prev}${snip}`)}
                  />
                </div>
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  maxLength={BBS_CONSTRAINTS.replyMax}
                  rows={3}
                  disabled={!user || !user.emailVerified}
                  placeholder={
                    user
                      ? 'Write a reply...'
                      : 'Read-only mode — Sign in to reply.'
                  }
                  className="neu-inset-sm w-full resize-none px-2.5 py-2 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none disabled:opacity-60"
                />
                <div className="flex justify-end">
                  {user ? (
                    <button
                      type="submit"
                      disabled={replyBusy || !replyText.trim() || !user.emailVerified}
                      className="neu-btn flex items-center gap-1.5 px-3 py-1.5 font-pixel text-[9px] font-bold text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
                    >
                      <Send size={11} />
                      <span>{replyBusy ? '...' : 'POST REPLY'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="neu-btn flex items-center gap-1.5 px-3 py-1.5 font-pixel text-[9px] font-bold text-[var(--craft-accent)] cursor-pointer"
                    >
                      <LogIn size={11} />
                      <span>SIGN IN TO REPLY</span>
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        ) : (
          /* Thread List View */
          <div className="space-y-3 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`${
                    selectedCategory === 'all'
                      ? 'neu-btn-active text-[var(--craft-accent)]'
                      : 'neu-btn'
                  } px-2 py-1 font-pixel text-[8px] font-bold cursor-pointer`}
                >
                  ALL
                </button>
                {BBS_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`${
                      selectedCategory === cat.id
                        ? 'neu-btn-active text-[var(--craft-accent)]'
                        : 'neu-btn'
                    } px-2 py-1 font-pixel text-[8px] font-bold cursor-pointer`}
                    title={cat.description}
                  >
                    {cat.shortLabel}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <div className="neu-inset-sm flex items-center gap-1.5 px-2 py-1">
                  <Search size={11} className="text-[var(--craft-text-muted)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search..."
                    className="w-28 bg-transparent font-mono-tech text-[11px] outline-none sm:w-36"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadThreads()}
                  aria-label="Refresh"
                  className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
                >
                  <RefreshCw size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!ensureWriteReady()) return;
                    setNewCategory(
                      selectedCategory !== 'all' && (selectedCategory !== 'news' || isAdmin)
                        ? selectedCategory
                        : 'help'
                    );
                    setComposerError('');
                    setComposerOpen(true);
                  }}
                  className="neu-btn flex items-center gap-1 px-2.5 py-1 font-pixel text-[9px] font-bold text-[var(--craft-accent)] cursor-pointer"
                >
                  <Plus size={12} />
                  <span>NEW</span>
                </button>
              </div>
            </div>

            {threadsError && (
              <div className="border border-[var(--craft-danger)]/50 bg-[var(--craft-danger)]/10 p-2.5 font-mono-tech text-[10px] text-[var(--craft-danger)]">
                {threadsError}
              </div>
            )}

            {threadsLoading ? (
              <div className="neu-inset-sm p-6 text-center font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                Loading PULSAR BBS...
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="neu-inset-sm space-y-2 p-6 text-center">
                <p className="font-pixel text-[10px] font-bold text-[var(--craft-text)]">
                  NO THREADS YET
                </p>
                <p className="font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                  Start the first discussion in this category!
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredThreads.map((thr) => {
                  const meta = getCategoryMeta(thr.category);
                  return (
                    <button
                      key={thr.id}
                      type="button"
                      onClick={() => setSelectedThreadId(thr.id)}
                      className="neu-btn flex w-full items-center gap-3 px-3 py-2 text-left cursor-pointer hover:border-[var(--craft-accent)]"
                    >
                      <BbsAvatar src={thr.authorAvatar} name={thr.authorName} size={32} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            style={{ backgroundColor: meta.accent }}
                            className="px-1 py-0.2 font-pixel text-[7px] font-bold text-white"
                          >
                            {meta.shortLabel}
                          </span>
                          {thr.pinned && <Pin size={10} className="text-[#D97706]" />}
                          {thr.locked && <Lock size={10} className="text-[var(--craft-danger)]" />}
                          <span className="truncate font-mono-tech text-[12px] font-bold text-[var(--craft-text)]">
                            {thr.title}
                          </span>
                        </div>
                        <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                          by <strong className="text-[var(--craft-text)]">{thr.authorName}</strong> ·{' '}
                          {formatBbsTimestamp(thr.lastActivityAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end font-mono-tech">
                        <span className="text-[11px] font-bold tabular-nums text-[var(--craft-text)]">
                          {thr.replyCount}
                        </span>
                        <span className="text-[9px] text-[var(--craft-text-muted)]">
                          {thr.replyCount === 1 ? 'reply' : 'replies'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Status Strip */}
      <div className="flex items-center justify-end border-t border-[var(--craft-divider)] bg-[var(--craft-topbar)] px-3 py-1 font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
        <span>
          {threads.length} {threads.length === 1 ? 'thread' : 'threads'}
        </span>
      </div>

      {/* New Thread Modal */}
      {composerOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setComposerOpen(false);
          }}
        >
          <div className="neu-window w-full max-w-lg overflow-hidden">
            <div
              style={{
                backgroundColor: bbsIdentity.strip,
                borderBottom: '2px solid var(--craft-ink-border)',
              }}
              className="craft-titlebar-active flex h-8 items-center justify-between px-2.5"
            >
              <span
                style={{ backgroundColor: bbsIdentity.strip }}
                className={`border border-[var(--craft-ink-border)] px-1.5 py-0.5 font-pixel text-[10px] font-bold leading-none ${
                  bbsIdentity.isLightTitlebar ? 'text-[#181E29]' : 'text-white'
                }`}
              >
                NEW THREAD
              </span>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Close"
                className={`${
                  bbsIdentity.isLightTitlebar ? 'craft-titlebar-btn-light' : 'craft-titlebar-btn'
                } flex h-5 w-5 items-center justify-center cursor-pointer`}
              >
                <X size={11} />
              </button>
            </div>
            <form onSubmit={handleCreateThread} className="space-y-3 bg-[var(--craft-surface)] p-4">
              <label className="block space-y-1">
                <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                  CATEGORY
                </span>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as BbsCategory)}
                  className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
                >
                  {BBS_CATEGORIES.filter((c) => !c.adminOnly || isAdmin).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} — {c.description}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                  TITLE
                </span>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  minLength={BBS_CONSTRAINTS.titleMin}
                  maxLength={BBS_CONSTRAINTS.titleMax}
                  placeholder="What's this topic about?"
                  required
                  className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
                />
              </label>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                    MESSAGE
                  </span>
                  <BbsCodeInsertButton
                    onInsert={(snip) => setNewBody((prev) => `${prev}${snip}`)}
                  />
                </div>
                <textarea
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  minLength={BBS_CONSTRAINTS.bodyMin}
                  maxLength={BBS_CONSTRAINTS.bodyMax}
                  rows={6}
                  placeholder="Write your post... (wrap code snippets in ``` blocks)"
                  required
                  className="neu-inset-sm w-full resize-none px-2.5 py-2 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
                />
              </div>

              {composerError && (
                <p className="border border-[var(--craft-danger)]/50 bg-[var(--craft-danger)]/10 px-2.5 py-1.5 font-mono-tech text-[10px] text-[var(--craft-danger)]">
                  {composerError}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="neu-btn px-3 py-1.5 font-pixel text-[9px] font-bold cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={composerBusy}
                  className="neu-btn px-3 py-1.5 font-pixel text-[9px] font-bold text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
                >
                  {composerBusy ? 'POSTING...' : 'POST THREAD'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Member Profile Quick View */}
      {inspectedProfile && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setInspectedProfile(null);
          }}
        >
          <div className="neu-window w-full max-w-xs overflow-hidden">
            <div
              style={{
                backgroundColor: bbsIdentity.strip,
                borderBottom: '2px solid var(--craft-ink-border)',
              }}
              className="craft-titlebar-active flex h-8 items-center justify-between px-2.5"
            >
              <span
                style={{ backgroundColor: bbsIdentity.strip }}
                className={`border border-[var(--craft-ink-border)] px-1.5 py-0.5 font-pixel text-[10px] font-bold leading-none ${
                  bbsIdentity.isLightTitlebar ? 'text-[#181E29]' : 'text-white'
                }`}
              >
                MEMBER
              </span>
              <button
                type="button"
                onClick={() => setInspectedProfile(null)}
                aria-label="Close"
                className={`${
                  bbsIdentity.isLightTitlebar ? 'craft-titlebar-btn-light' : 'craft-titlebar-btn'
                } flex h-5 w-5 items-center justify-center cursor-pointer`}
              >
                <X size={11} />
              </button>
            </div>
            <div className="flex flex-col items-center gap-2.5 bg-[var(--craft-surface)] p-4 text-center">
              <BbsAvatar src={inspectedProfile.avatar} name={inspectedProfile.name} size={64} />
              <p className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">
                {inspectedProfile.name}
              </p>
              <p className="font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                {inspectedProfile.loading
                  ? 'Loading profile...'
                  : inspectedProfile.bio || 'No bio added yet.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Email & Password + Google Auth Modal */}
      {authModalOpen && (
        <BbsAuthModal
          titlebarColor={bbsIdentity.strip}
          isLightTitlebar={bbsIdentity.isLightTitlebar}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(msg) => onNotify(msg)}
        />
      )}
    </div>
  );
}
