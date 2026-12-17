import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  MessageCircle,
  Reply,
  Pencil,
  Trash2,
} from "lucide-react";
import { avatarPortrait } from "./avatars";
import { readableError } from "./domain";
import {
  type CommunityGateway,
  type CommunitySession,
  type CommunityPost,
} from "./community";
import type { PlayerSummary } from "./academic";
import "./community.css";

/** React escapes all text. Only explicit http(s) links get anchors; no previews or fetches. */
export function MessageText({ text }: { text: string }) {
  return (
    <p className="community-message">
      {text.split(/(https?:\/\/[^\s<>]+)/g).map((part, i) => {
        if (!/^https?:\/\//i.test(part))
          return <Fragment key={i}>{part}</Fragment>;
        const url = part.replace(/[.,!?;:)]+$/, ""),
          tail = part.slice(url.length);
        try {
          const parsed = new URL(url);
          if (!["http:", "https:"].includes(parsed.protocol)) throw Error();
        } catch {
          return <Fragment key={i}>{part}</Fragment>;
        }
        return (
          <Fragment key={i}>
            <a href={url} target="_blank" rel="noopener noreferrer nofollow">
              {url}
            </a>
            {tail}
          </Fragment>
        );
      })}
    </p>
  );
}

export function CommunityBoard({
  gateway,
  players,
  forceOpen = false,
  previewOnly = false,
  initialActorId = "",
}: {
  gateway: CommunityGateway;
  players: PlayerSummary[];
  forceOpen?: boolean;
  previewOnly?: boolean;
  initialActorId?: string;
}) {
  const [open, setOpen] = useState(false),
    [posts, setPosts] = useState<CommunityPost[]>([]),
    [actorId, setActorId] = useState(initialActorId),
    [session, setSession] = useState<CommunitySession | null>(null),
    [seen, setSeen] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [replying, setReplying] = useState<string | null>(null),
    [editing, setEditing] = useState<string | null>(null),
    [deleting, setDeleting] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [more, setMore] = useState(false);
  const paging = useRef(false);
  const submitting = useRef(false),
    reader = actorId || "visitor";
  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (gateway.board) {
          const page = await gateway.board(open, reader);
          if (active) {
            setPosts(page.posts);
            setSeen(page.seen);
            setUnreadCount(page.unread);
            setMore(page.more);
          }
          return;
        }
        const [items, read] = await Promise.all([
          gateway.list(),
          gateway.readThrough(reader),
        ]);
        if (active) {
          setPosts(items);
          setSeen(read);
        }
      } catch (e) {
        if (active) setError(readableError(e));
      }
    };
    void load();
    const unsubscribe = gateway.subscribe(() => void load());
    const visible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      unsubscribe();
      document.removeEventListener("visibilitychange", visible);
    };
  }, [gateway, reader, open]);
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = feed.current;
    const last = node?.lastElementChild;
    if (!node || !last || !open || !more || !gateway.board) return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || paging.current || !active) return;
      paging.current = true;
      void gateway.board!(true, reader, true)
        .then(page => {
          if (active) {
            setPosts(page.posts);
            setMore(page.more);
          }
        })
        .catch(e => { if (active) setError(readableError(e)); })
        .finally(() => { paging.current = false; });
    }, { root: node, rootMargin: "200px" });
    observer.observe(last);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [open, posts, more, gateway, reader]);
  useEffect(() => {
    let active = true;
    setSession(null);
    setReplying(null);
    setEditing(null);
    setDeleting(null);
    if (actorId)
      void gateway
        .connect(actorId)
        .then((value) => {
          if (active) setSession(value);
        })
        .catch((e) => {
          if (active) setError(readableError(e));
        });
    return () => {
      active = false;
    };
  }, [gateway, actorId]);
  useEffect(() => {
    if (!open || document.visibilityState !== "visible") return;
    let active = true;
    const latest = Math.max(0, ...posts.map((p) => p.sequence));
    if (latest > seen)
      void gateway
        .markRead(reader, latest)
        .then(() => {
          if (active) setSeen(latest);
        })
        .catch((e) => {
          if (active) setError(readableError(e));
        });
    return () => {
      active = false;
    };
  }, [open, posts, gateway, reader, seen]);
  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      if (submitting.current || previewOnly) return false;
      submitting.current = true;
      setBusy(true);
      setError("");
      try {
        await action();
        setPosts(await gateway.list());
        return true;
      } catch (e) {
        setError(readableError(e));
        return false;
      } finally {
        submitting.current = false;
        setBusy(false);
      }
    },
    [gateway, previewOnly],
  );
  const unread = gateway.board ? unreadCount : posts.filter(
    (p) => !p.deleted && p.sequence > seen && p.author.id !== actorId,
  ).length;
  const roots = posts.filter(
    (p) =>
      !p.parentId &&
      (!p.deleted || posts.some((r) => r.parentId === p.id && !r.deleted)),
  );
  const message = (post: CommunityPost, reply = false) => {
    const own = session?.identity.id === post.author.id;
    return (
      <article
        className={`community-post ${reply ? "community-reply" : ""}`}
        key={post.id}
        data-post-id={post.id}
      >
        <header>
          <img src={avatarPortrait(post.author.avatarId)} alt="" />
          <div>
            <strong>{post.author.name}</strong>
            <time
              dateTime={post.createdAt}
              title={new Date(post.createdAt).toLocaleString()}
            >
              {new Date(post.createdAt).toLocaleString([], {
                dateStyle: "medium",
                timeStyle: "short",
              })}
              {post.revision && !post.deleted ? " · edited" : ""}
            </time>
          </div>
          {!reply && (
            <span className="community-category">{post.category}</span>
          )}
        </header>
        {editing === post.id ? (
          <MessageComposer
            key={`edit-${post.id}`}
            initialBody={post.body}
            initialCategory={post.category}
            label="Edit message"
            submitLabel="Save changes"
            disabled={busy || previewOnly}
            onCancel={() => setEditing(null)}
            onSubmit={async (body, category) => {
              const ok = await run(() =>
                session!.edit(post.id, body, category, post.revision),
              );
              if (ok) setEditing(null);
              return ok;
            }}
          />
        ) : post.deleted ? (
          <p className="community-deleted">Message deleted.</p>
        ) : (
          <MessageText text={post.body} />
        )}
        {!post.deleted && editing !== post.id && (
          <div className="community-actions">
            {!reply && (
              <button
                type="button"
                disabled={!session}
                onClick={() =>
                  setReplying(replying === post.id ? null : post.id)
                }
              >
                <Reply size={13} />
                Reply
              </button>
            )}
            {own && (
              <>
                <button
                  type="button"
                  disabled={busy || previewOnly}
                  onClick={() => setEditing(post.id)}
                >
                  <Pencil size={12} />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy || previewOnly}
                  onClick={() => setDeleting(post.id)}
                >
                  <Trash2 size={12} />
                  Delete
                </button>
              </>
            )}
          </div>
        )}
        {deleting === post.id && (
          <div className="community-confirm">
            <span>Delete this message?</span>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (await run(() => session!.remove(post.id, post.revision)))
                  setDeleting(null);
              }}
            >
              Confirm delete
            </button>
            <button type="button" onClick={() => setDeleting(null)}>
              Cancel
            </button>
          </div>
        )}
        {!reply && (
          <div className="community-replies">
            {posts
              .filter((p) => p.parentId === post.id && !p.deleted)
              .map((p) => message(p, true))}
          </div>
        )}
        {!reply && replying === post.id && session && (
          <MessageComposer
            key={`reply-${post.id}-${actorId}`}
            label={`Reply to ${post.author.name}`}
            submitLabel="Post reply"
            disabled={busy || previewOnly}
            onCancel={() => setReplying(null)}
            onSubmit={async (body, category, operationId) => {
              const ok = await run(() =>
                session.post({
                  body,
                  category,
                  parentId: post.id,
                  operationId,
                }),
              );
              if (ok) setReplying(null);
              return ok;
            }}
          />
        )}
      </article>
    );
  };
  return (
    <section
      className="community-board"
      data-tour="community-board"
      aria-label="Community Board"
    >
      <button
        className="community-toggle"
        aria-expanded={open}
        aria-controls="community-content"
        onClick={() => setOpen(!open)}
      >
        <MessageCircle size={18} />
        <strong>Community Board</strong>
        {!open && unread > 0 && (
          <span
            className="unread-badge"
            aria-label={`${unread} unread messages`}
          >
            {unread}
          </span>
        )}
        <ChevronDown className={open ? "open" : ""} size={16} />
      </button>
      {open && (
        <div id="community-content" className="community-content">
          <p className="community-scope">
            {gateway.scope === "local"
              ? "Shared in this browser only. Online sharing will require verified sign-in."
              : "Shared with your signed-in study group."}
          </p>
          <label className="community-author">
            Posting as
            <select
              aria-label="Community posting profile"
              value={actorId}
              disabled={busy}
              onChange={(e) => {
                setActorId(e.target.value);
                setError("");
              }}
            >
              <option value="">Select your profile</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {previewOnly && (
            <p className="community-scope">
              Tour preview: explore the board and draft a message; posting is
              off.
            </p>
          )}
          {session ? (
            <MessageComposer
              key={actorId}
              label="Community message"
              submitLabel="Post message"
              disabled={busy || previewOnly}
              onSubmit={(body, category, operationId) =>
                run(() => session.post({ body, category, operationId }))
              }
            />
          ) : (
            <p className="community-scope">
              Select your own profile to post or reply. No need to enter a
              course.
            </p>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div ref={feed} className="community-posts" aria-label="Community messages">
            {roots.map((p) => message(p))}
            {!roots.length && (
              <p className="community-empty">
                No messages yet. Share a question, study tip, encouragement or
                prayer request.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function MessageComposer({
  label,
  submitLabel,
  initialBody = "",
  initialCategory = "General",
  disabled,
  onCancel,
  onSubmit,
}: {
  label: string;
  submitLabel: string;
  initialBody?: string;
  initialCategory?: CommunityPost["category"];
  disabled: boolean;
  onCancel?: () => void;
  onSubmit: (
    body: string,
    category: CommunityPost["category"],
    operationId: string,
  ) => Promise<boolean>;
}) {
  const [body, setBody] = useState(initialBody),
    operation = useRef(crypto.randomUUID());
  return (
    <form
      className="community-composer"
      onSubmit={async (e) => {
        e.preventDefault();
        if (disabled || !body.trim()) return;
        if (await onSubmit(body, initialCategory, operation.current)) {
          setBody("");
          operation.current = crypto.randomUUID();
        }
      }}
    >
      <textarea
        aria-label={label}
        value={body}
        maxLength={6000}
        rows={3}
        placeholder="A question, prayer request, study tip or encouragement…"
        onChange={(e) => setBody(e.target.value)}
      />
      <div>
        <span className="composer-buttons">
          {onCancel && (
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit" disabled={disabled || !body.trim()}>
            {submitLabel}
          </button>
        </span>
      </div>
    </form>
  );
}
