import React, { useState, useEffect, lazy, Suspense } from "react";
import { useParams, Link } from "react-router-dom";
import {
  Share2,
  Pin,
  Star,
  Trash2,
  Archive,
  ArchiveRestore,
  Undo2,
  Copy,
  Grid2X2,
  List,
  Plus,
  Upload,
  Notebook,
  Clock,
  Search,
  BookOpen,
  Link2,
} from "lucide-react";
import DOMPurify from "dompurify";
import { deviceApi } from "../device";
import {
  colors,
  deviceOnly,
  ServiceNotice,
  api as cloudApi,
  Icon,
  toast,
  confirmAction,
  copy,
} from "../ui";
import StickyBoard from "./StickyBoard";
import ShareNote from "./ShareNote";
const Editor = lazy(() => import("./NoteEditor"));
const date = (t) =>
  new Date(t).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function Reader() {
  const { id } = useParams();
  const [note, N] = useState();
  useEffect(() => {
    if (deviceOnly) return;
    cloudApi
      .get("/public/notes/" + id)
      .then(N)
      .catch(() => N(null));
  }, [id]);
  if (deviceOnly) return <ServiceNotice feature="Shared account notes are" />;
  if (!note)
    return note === null ? (
      <h2>This note is unavailable.</h2>
    ) : (
      <div className="loading" />
    );
  return (
    <article className="reading">
      <div className="row">
        <Link to={"/u/" + note.author}>@{note.author}</Link>
        <Icon
          label="Copy link"
          icon={Link2}
          onClick={() => copy(location.href)}
        />
      </div>
      <h2>{note.title || "Untitled"}</h2>
      <small>
        Published {date(note.publishedAt)} · Edited {date(note.updatedAt)}
      </small>
      <div
        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(note.content) }}
      />
    </article>
  );
}
const sections = {
  "All notes": Notebook,
  Recent: Clock,
  Pinned: Pin,
  Favorites: Star,
  Archive,
  Trash: Trash2,
};
export default function NoteList({ user }) {
  const api = user?.device ? deviceApi : cloudApi;
  const { username } = useParams();
  const [sharing, setSharing] = useState(null);
  const [view, V] = useState("All notes"),
    [q, Q] = useState(""),
    [sort, S] = useState("new"),
    [page, P] = useState(1),
    [tag, T] = useState(""),
    [category, C] = useState(""),
    [filters, F] = useState({}),
    [rows, R] = useState(),
    [grid, G] = useState(true),
    [edit, E] = useState(),
    [tick, refresh] = useState(0);
  const reload = () => refresh((x) => x + 1);
  const path = user
    ? "/notes"
    : username
      ? "/public/users/" + encodeURIComponent(username)
      : "/public/notes";
  useEffect(() => {
    if (user)
      api
        .get("/notes/filters")
        .then(F)
        .catch(() => {});
  }, [user, tick]);
  useEffect(() => {
    let active = true;
    if (deviceOnly && !user) return;
    const timer = setTimeout(
      () => {
        R(undefined);
        api
          .get(path, {
            params: {
              page,
              q,
              sort,
              tag: tag || undefined,
              category: category || undefined,
              view,
            },
          })
          .then((data) => {
            if (active) {
              if (!data.items.length && page > 1) P(page - 1);
              else R(data);
            }
          })
          .catch(() => active && R(null));
      },
      q ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, page, q, tag, category, sort, view, tick]);
  const create = async (data = {}) => {
    try {
      const n = await api.post("/notes", {
        color: user.device
          ? colors[
              Number(localStorage.getItem("notefolio:nextColor") || 0) %
                colors.length
            ]
          : user.preferences.color,
        ...data,
      });
      if (user.device)
        localStorage.setItem(
          "notefolio:nextColor",
          String((colors.indexOf(n.color) + 1) % colors.length),
        );
      E(n);
      reload();
    } catch {
      return;
    }
  };
  useEffect(() => {
    function key(e) {
      if (
        user &&
        !edit &&
        (e.ctrlKey || e.metaKey) &&
        e.altKey &&
        e.key.toLowerCase() === "n"
      ) {
        e.preventDefault();
        create();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 30000 || !/[.](txt|md)$/i.test(file.name))
      return toast("Select TXT or MD up to 30 KB");
    const p = document.createElement("p");
    p.textContent = await file.text();
    create({
      title: file.name.slice(0, 200),
      content: "<p>" + p.innerHTML.replace(/\r?\n/g, "<br>") + "</p>",
    });
  }
  if (deviceOnly && !user)
    return (
      <section className="feed">
        <h2>{username ? "@" + username : "Public notes"}</h2>
        <ServiceNotice feature="Public notes are" />
      </section>
    );
  function actions(n) {
    const path = "/notes/" + n._id;
    const change = (data, url = "") =>
      api
        .patch(path + url, data)
        .then(reload)
        .catch(() => {});
    const remove = () =>
      confirmAction(
        n.isDeleted ? "Delete forever" : "Move to trash",
        n.isDeleted
          ? "This cannot be undone."
          : user.device
            ? "Move this device note to trash?"
            : "Sharing links will stop working.",
        () =>
          api
            .delete(path + (n.isDeleted ? "/permanent" : ""))
            .then(reload)
            .catch(() => {}),
      );
    return (
      <div className="tools">
        {n.isDeleted ? (
          <Icon
            label="Restore"
            icon={Undo2}
            onClick={() => change({}, "/restore")}
          />
        ) : (
          <>
            <Icon
              icon={Pin}
              label={n.isPinned ? "Unpin" : "Pin"}
              aria-pressed={n.isPinned}
              onClick={() => change({ isPinned: !n.isPinned })}
            />
            <Icon
              icon={Star}
              label="Favorite"
              aria-pressed={n.isFavorite}
              onClick={() => change({ isFavorite: !n.isFavorite })}
            />
            <Icon
              icon={n.isArchived ? ArchiveRestore : Archive}
              label={n.isArchived ? "Unarchive" : "Archive"}
              onClick={() =>
                n.shareId
                  ? confirmAction("Archive", "This revokes sharing.", () =>
                      change({ isArchived: true }),
                    )
                  : change({ isArchived: !n.isArchived })
              }
            />
            <Icon
              icon={Share2}
              label="Share note"
              onClick={() => setSharing(n)}
            />
            <Icon
              icon={Copy}
              label="Duplicate"
              onClick={() =>
                create({
                  title: ("Copy of " + n.title).slice(0, 200),
                  content: n.content,
                  color: n.color,
                  tags: n.tags,
                  category: n.category,
                })
              }
            />
          </>
        )}
        <Icon
          icon={Trash2}
          label={n.isDeleted ? "Delete forever" : "Trash note"}
          onClick={remove}
        />
      </div>
    );
  }
  return (
    <div className={user ? "workspace" : "feed"}>
      {user && (
        <aside aria-label="Note collections">
          <button className="primary" onClick={() => create()}>
            <Plus size={18} /> New note
          </button>
          {Object.entries(sections).map(([name, I]) => (
            <button
              key={name}
              aria-pressed={name === view}
              onClick={() => {
                V(name);
                P(1);
                S("new");
                T("");
                C("");
                Q("");
              }}
            >
              <I size={17} />
              {name}
            </button>
          ))}
          <label className="import">
            <Upload size={17} /> Import text
            <input
              aria-label="Import text"
              type="file"
              accept=".md,.txt"
              onChange={upload}
            />
          </label>
          {!user.device && <Link to="/settings">Settings</Link>}
        </aside>
      )}
      <section>
        <div className="workspaceHead">
          <div className="row">
            <h2>
              {user?.device
                ? grid && view === "All notes"
                  ? "Sticky board"
                  : view
                : user
                  ? view
                  : username
                    ? "@" + username
                    : "Public notes"}
            </h2>
            <Icon
              icon={grid ? List : Grid2X2}
              label={grid ? "List view" : "Board view"}
              onClick={() => G(!grid)}
            />
          </div>
          {user && !user.device && (
            <small className="hello">
              Hello, {user.displayName || user.username}
            </small>
          )}
          {user?.device && (
            <details className="deviceInfo">
              <summary>Saved in this browser only</summary>Anyone using this
              profile can read these notes. Export them before clearing site
              data.
            </details>
          )}
          <div className="tools filters">
            <label className="search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search notes"
                maxLength={100}
                value={q}
                onChange={(e) => {
                  Q(e.target.value);
                  P(1);
                }}
              />
            </label>
            {user &&
              [
                ["Tags", filters.tags, tag, T],
                ["Categories", filters.categories, category, C],
              ].map(([title, options, value, set]) => (
                <select
                  aria-label={title}
                  key={title}
                  value={value}
                  onChange={(e) => {
                    set(e.target.value);
                    P(1);
                  }}
                >
                  <option value="">{title}</option>
                  {options?.filter(Boolean).map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ))}
            {view !== "Recent" && (
              <select
                aria-label="Sort"
                value={sort}
                onChange={(e) => {
                  S(e.target.value);
                  if (user) G(false);
                  P(1);
                }}
              >
                <option value="new">Last edited</option>
                <option value="old">Oldest first</option>
                <option value="title">Title A–Z</option>
              </select>
            )}
          </div>
        </div>
        {rows === undefined ? (
          <div className="loading" />
        ) : rows === null ? (
          <button onClick={reload}>Try again</button>
        ) : grid && user && view !== "Trash" ? (
          <StickyBoard
            key={view + page}
            notes={rows.items}
            owner={user._id}
            edit={E}
            actions={actions}
            create={create}
            filtered={q || tag || category || view !== "All notes"}
          />
        ) : !rows.items.length ? (
          <div className="empty">
            <BookOpen size={40} />
            <h3>
              {q || tag || category ? "No matching notes" : "Nothing here yet"}
            </h3>
            {user && <button onClick={() => create()}>Write a note</button>}
          </div>
        ) : (
          <div className={grid ? "cards" : "stack"}>
            {rows.items.map((n) => {
              const body = (
                <>
                  <small>
                    {user
                      ? n.visibility
                      : "@" + n.author + " · Published " + date(n.publishedAt)}
                  </small>
                  <h3>{n.title || "Untitled"}</h3>
                  <p>{n.plainText.slice(0, 350)}</p>
                  <small>
                    {n.category} {n.tags.map((x) => " #" + x)} · Edited{" "}
                    {date(n.updatedAt)}
                  </small>
                </>
              );
              return (
                <article key={n._id || n.shareId} className={"card " + n.color}>
                  {user ? (
                    <>
                      <button
                        className="open"
                        disabled={n.isDeleted}
                        onClick={() => E(n)}
                      >
                        {body}
                      </button>
                      {actions(n)}
                    </>
                  ) : (
                    <Link to={"/s/" + n.shareId}>{body}</Link>
                  )}
                </article>
              );
            })}
          </div>
        )}
        <div className="tools">
          {page > 1 && <button onClick={() => P(page - 1)}>Previous</button>}
          {rows?.more && <button onClick={() => P(page + 1)}>Next</button>}
        </div>
      </section>
      {sharing && (
        <ShareNote
          note={sharing}
          device={user.device}
          close={() => setSharing(null)}
          onChange={(n) => {
            setSharing(n);
            reload();
          }}
        />
      )}
      {edit && (
        <Suspense fallback={<div className="loading" />}>
          <Editor
            note={edit}
            user={user}
            close={() => {
              E(null);
              reload();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
