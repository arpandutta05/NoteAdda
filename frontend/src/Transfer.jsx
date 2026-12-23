import React, { useState, useRef, useEffect } from "react";
import {
  Send,
  Download,
  Eye,
  Users,
  Copy,
  Paperclip,
  FileText,
  X,
  ArrowRight,
  Plus,
  Infinity as InfinityIcon,
  Pencil,
  LogOut,
  MessagesSquare,
  ShieldCheck,
  FileUp,
  FolderOpen,
  ArrowLeftRight,
} from "lucide-react";
import { deviceOnly, ServiceNotice, api, Icon, Modal } from "./ui";
import "./transfer.css";
const hosted =
  import.meta.env.VITE_API_URL === "/api" && location.pathname !== "/nearby";
const root = "/transfers/",
  storage = "notefolio:room:" + location.pathname,
  nearby = location.pathname === "/nearby";
const headers = (room) => ({ "X-Code": room.code, "X-Transfer": room.token });
const post = (path, data, room, options = {}) =>
  api.post(root + path, data, {
    silent: true,
    headers: room ? headers(room) : {},
    ...options,
  });
function restore() {
  try {
    const last = JSON.parse(sessionStorage.getItem(storage));
    if (last?.token && !last.expires) return last;
  } catch {
    return null;
  }
  return null;
}
function size(n) {
  return n >= 1048576
    ? (n / 1048576).toFixed(1) + " MB"
    : Math.ceil(n / 1024) + " KB";
}
function Art() {
  return (
    <svg viewBox="0 0 420 152" className="roomArt" aria-hidden="true">
      <path
        d="M30 115C120 188 265 48 163 54S177 179 342 48"
        stroke="#275348"
        strokeWidth="2"
        strokeDasharray="6 6"
        fill="none"
      />
      <g
        transform="translate(40 31) rotate(-10 44 43)"
        stroke="#213d36"
        strokeWidth="2.6"
        strokeLinejoin="round"
      >
        <path d="M0 20V6Q0 0 8 0H39L51 13H104V86H0Z" fill="#ffb66b" />
        <path d="M20 64V12H82L95 26V65Z" fill="#fff9ed" />
        <path d="M30 26H65M30 35H73" />
        <path d="M0 86L9 42H117L104 86Z" fill="#ffdc71" />
      </g>
      <g stroke="#213d36" strokeWidth="2.7" strokeLinejoin="round">
        <path fill="#fffef0" d="M264 38L390 14L334 102L319 60Z" />
        <path d="M319 60L390 14L300 51L301 83Z" fill="#ff9979" />
        <path d="M301 83L323 72L319 60Z" fill="#b55540" />
      </g>
      <path
        d="M212 14v26m-13-13h26m144 72v20m-10-10h20M20 38h14m-7-7v14"
        stroke="#245447"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
function name(id) {
  return id === 1 ? "Host" : "Guest " + (id - 1);
}
function Composer({ room, busy, submit, text, setText, file, setFile }) {
  const input = useRef();
  function choose(f) {
    if (f) {
      setFile(f);
      input.current.form.focus();
      input.current.value = "";
    }
  }
  return (
    <form
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
          return;
        if (
          e.target.tagName !== "TEXTAREA" &&
          !(file && e.target === e.currentTarget)
        )
          return;
        e.preventDefault();
        if (!busy && !e.repeat && (file || text.trim()))
          e.currentTarget.requestSubmit();
      }}
      tabIndex={-1}
      className={"composer" + (room ? " connected" : "")}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!busy) choose(e.dataTransfer.files[0]);
      }}
    >
      <input
        hidden
        type="file"
        ref={input}
        onChange={(e) => choose(e.target.files[0])}
      />
      {file ? (
        <div className="attachment">
          <FileText />
          <span>
            {file.name}
            <small>{size(file.size)}</small>
          </span>
          <Icon
            label="Remove file"
            icon={X}
            disabled={busy}
            onClick={() => setFile(null)}
          />
        </div>
      ) : (
        <textarea
          readOnly={busy}
          aria-label="Message"
          placeholder={
            room
              ? "Write a message or drop a file…"
              : "Add a message, or start with an empty room…"
          }
          rows={room ? 2 : 4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          title="Enter to send, Shift+Enter for a new line"
        />
      )}
      <div className="roomActions">
        <button
          type="button"
          className="attach"
          disabled={busy}
          onClick={() => input.current.click()}
        >
          <Paperclip size={18} />
          {file ? "Replace file" : "Attach file"}
        </button>
        <button
          className="primary"
          disabled={busy || (!!room && !file && !text.trim())}
        >
          {room ? <Send size={17} /> : <Plus size={18} />}
          {busy ? "Please wait…" : room ? "Send" : "Create room"}
        </button>
      </div>
    </form>
  );
}
export default function Transfer() {
  const [room, setRoom] = useState(restore),
    [code, C] = useState(""),
    [text, T] = useState(""),
    [file, F] = useState(null),
    [busy, B] = useState(false),
    [message, M] = useState(""),
    [others, O] = useState(null);
  const hostPrefix = storage + ":host:";
  const [outgoing, setOutgoing] = useState(null);
  const [pending, setPending] = useState(null);
  function hosts() {
    try {
      return Object.keys(localStorage)
        .filter((k) => k.startsWith(hostPrefix))
        .map((k) => JSON.parse(localStorage.getItem(k)))
        .filter((v) => v?.host);
    } catch {
      return [];
    }
  }
  function remember(value) {
    setOutgoing(null);
    setRoom(value);
    try {
      if (value?.host)
        localStorage.setItem(hostPrefix + value.code, JSON.stringify(value));
      if (value) sessionStorage.setItem(storage, JSON.stringify(value));
      else sessionStorage.removeItem(storage);
    } catch {
      /* In-memory rooms still work. */
    }
  }
  useEffect(() => {
    if (deviceOnly) return;
    const id =
      crypto.randomUUID?.() ||
      "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const v = crypto.getRandomValues(new Uint8Array(1))[0];
        return (c === "x" ? v & 15 : (v & 3) | 8).toString(16);
      });
    let active = true;
    const ping = () =>
      post("presence", { id })
        .then((r) => active && O(r.others))
        .catch(() => active && O(null));
    ping();
    const t = setInterval(ping, 6500);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);
  function exit(reason) {
    if (room?.host)
      try {
        localStorage.removeItem(hostPrefix + room.code);
      } catch {
        /* Storage unavailable */
      }
    remember(null);
    M(reason);
    C("");
    F(null);
    T("");
  }
  async function run(fn) {
    if (busy || deviceOnly) return;
    B(true);
    M("");
    try {
      await fn();
    } catch (e) {
      M(
        e.response?.data?.error ||
          (e.response?.status === 429
            ? "Too many requests. Try again shortly."
            : "Check your connection and try again."),
      );
    } finally {
      B(false);
    }
  }
  async function send() {
    const blob = file || new Blob([text]);
    let current = room;
    if (!current) {
      current = await post("create");
      remember(current);
    }
    if (!file && !text.trim()) return;
    const draft = {
      author: current.id,
      time: Date.now(),
      name: file?.name || "message.txt",
      size: blob.size,
      text: !file,
      body: !file && blob.size <= 8192 ? text : undefined,
    };
    setOutgoing(draft);
    if (file) setPending(0);
    let receipt;

    try {
      const chunkSize = hosted ? 3 * 1024 * 1024 : Math.max(1, blob.size);
      const upload = hosted ? crypto.randomUUID() : "";
      const count = Math.max(1, Math.ceil(blob.size / chunkSize));
      for (let index = 0; index < count; index++) {
        const offset = index * chunkSize;
        const transmit = () =>
          post(
            "upload",
            hosted ? blob.slice(offset, offset + chunkSize) : blob,
            current,
            {
              timeout: hosted ? 120000 : 0,
              onUploadProgress: (e) =>
                file &&
                setPending(
                  Math.round((100 * (offset + e.loaded)) / (blob.size || 1)),
                ),
              headers: {
                ...headers(current),
                ...(hosted
                  ? {
                      "X-Upload": upload,
                      "X-Part": String(index),
                      "X-Final": index === count - 1 ? "1" : "0",
                    }
                  : {}),
                "X-Name": encodeURIComponent(file?.name || "message.txt"),
                "X-Text": file ? "0" : "1",
                "Content-Type": "application/octet-stream",
              },
            },
          );
        for (let attempt = 0; ; attempt++) {
          try {
            receipt = await transmit();
            break;
          } catch (error) {
            const status = error.response?.status;
            if (
              !hosted ||
              attempt >= 2 ||
              (status && status < 500 && status !== 409)
            )
              throw error;
            await new Promise((resolve) =>
              setTimeout(resolve, 500 * (attempt + 1)),
            );
          }
        }
      }
      setOutgoing({
        ...draft,
        id: receipt.id,
        time: receipt.time || draft.time,
      });
    } catch (error) {
      setOutgoing(null);
      throw error;
    } finally {
      setPending(null);
    }
    if (file) F(null);
    else T("");
  }
  const composer = (
    <Composer
      room={room}
      busy={busy}
      submit={() => run(send)}
      text={text}
      setText={T}
      file={file}
      setFile={F}
    />
  );
  return (
    <div className="transferPage">
      {nearby && (
        <small>
          NoteAdda · Trusted Wi-Fi only. HTTP is unencrypted. Avoid sensitive
          files.
        </small>
      )}
      {message && (
        <div className="roomNotice" role="status">
          {message}
          <Icon label="Dismiss" icon={X} onClick={() => M("")} />
        </div>
      )}
      {room ? (
        <Room
          key={room.token}
          room={room}
          remember={remember}
          exit={exit}
          busy={busy}
          run={run}
          outgoing={outgoing}
          progress={pending}
          notify={M}
        >
          {composer}
        </Room>
      ) : (
        <>
          <div className="transferTitle">
            <div>
              <h1>Transfer room</h1>
              <p>
                Share messages and files with a group. Everyone can send and
                receive.
              </p>
            </div>
            {deviceOnly ? (
              <ServiceNotice feature="Transfer rooms are" />
            ) : (
              <small className="online">
                <Users size={16} />
                {others === null
                  ? "Connecting…"
                  : others + " other active " + (others === 1 ? "tab" : "tabs")}
              </small>
            )}
          </div>
          {hosts().length > 0 && (
            <div className="tools">
              Resume as host:
              {hosts().map((h) => (
                <button
                  key={h.code}
                  disabled={busy}
                  onClick={() => remember(h)}
                >
                  {h.code}
                </button>
              ))}
            </div>
          )}
          <fieldset className="lobby" disabled={deviceOnly}>
            <section className="startRoom">
              <span className="roomBadge">
                <FileUp />
              </span>
              <h2>Start a room</h2>
              <p>Get a five-character code to share with your group.</p>
              {composer}
            </section>
            <section className="joinRoom">
              <Art />
              <h2>Join a room</h2>
              <p>Enter the code from someone in the room.</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    remember(await post("join", { code }));
                    C("");
                    F(null);
                    T("");
                  });
                }}
              >
                <input
                  required
                  pattern="[A-Za-z0-9]{5}"
                  aria-label="Room code"
                  placeholder="R0M10"
                  autoComplete="off"
                  maxLength={5}
                  value={code}
                  onChange={(e) => C(e.target.value.trim().toUpperCase())}
                />
                <button
                  className="primary"
                  disabled={busy || code.length !== 5}
                >
                  Join room <ArrowRight size={18} />
                </button>
              </form>
            </section>
          </fieldset>
          <div className="roomFacts">
            <div>
              <InfinityIcon />
              <span>
                <b>Automatic cleanup</b>Rooms close after 30 minutes of
                inactivity.
              </span>
            </div>
            <div>
              <ArrowLeftRight />
              <span>
                <b>Two-way sharing</b>Upload files of any size that fits on the
                server.
              </span>
            </div>
            <div>
              <ShieldCheck />
              <span>
                <b>Keep the code private</b>Anyone with it can read past
                messages and post.
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const formats = new Map(
  Object.entries({
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    m4a: "audio/mp4",
    txt: "text/plain",
    md: "text/plain",
    csv: "text/plain",
    json: "text/plain",
    log: "text/plain",
  }),
);
function format(item) {
  return formats.get(item.name.split(".").pop().toLowerCase());
}
function FilePreview({ room, item, close }) {
  const [source, setSource] = useState(null);
  const [failed, setFailed] = useState(false);
  const mime = format(item);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    let url;
    async function load() {
      const { ticket } = await post("download", { id: item.id }, room, {
        signal,
      });
      const blob = await api.get(root + "download/" + ticket, {
        signal,
        responseType: "blob",
        silent: true,
        timeout: 0,
      });
      if (signal.aborted) return;
      if (blob.size !== item.size) throw Error("Incomplete file");
      url = URL.createObjectURL(blob.slice(0, blob.size, mime));
      const text = mime === "text/plain" ? await blob.text() : null;
      if (!signal.aborted) setSource({ url, text });
    }
    load().catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [room, item.id, item.size, mime]);
  const media = { src: source?.url, onError: () => setFailed(true) };
  return (
    <Modal label="File preview" close={close}>
      <div className="previewMedia">
        {failed ? (
          <p role="alert">
            Preview unavailable. Close this window and try Download.
          </p>
        ) : !source ? (
          <p role="status">Loading preview...</p>
        ) : mime.startsWith("image/") ? (
          <img {...media} alt={item.name} />
        ) : mime.startsWith("audio/") ? (
          <audio {...media} controls />
        ) : mime.startsWith("video/") ? (
          <video {...media} controls playsInline />
        ) : (
          <pre>{source.text}</pre>
        )}
      </div>
      <div className="row previewCaption">
        <span>
          {item.name}
          <small>{size(item.size)}</small>
        </span>
        {source && (
          <a className="primary" download={item.name} href={source.url}>
            <Download size={16} />
            Download
          </a>
        )}
      </div>
    </Modal>
  );
}
function mergeItems(previous, incoming) {
  const byId = new Map(previous.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}
function Room({
  outgoing,
  progress,
  room,
  remember,
  exit,
  run,
  busy,
  notify,
  children,
}) {
  const [preview, setPreview] = useState(null);
  const [items, I] = useState([]),
    [names, setNames] = useState({}),
    [draft, setDraft] = useState(null),
    [members, A] = useState([room.id]),
    [offline, O] = useState(false),
    [filesOnly, V] = useState(false);
  const stream = useRef(),
    follow = useRef(true);
  useEffect(() => {
    let active = true,
      timer,
      after = 0;
    async function poll() {
      let delay = document.hidden ? 3500 : 650;
      try {
        const next = await post("status", { after }, room);
        if (!active) return;
        if (next.more) delay = 300;
        setNames(next.names || {});
        A(next.members);
        O(false);
        if (next.items.length) {
          after += next.items.length;
          if (next.items.some((i) => i.author === room.id))
            follow.current = true;
          I((prev) => mergeItems(prev, next.items));
        }
      } catch (e) {
        if (!active) return;
        if (e.response?.status === 404) {
          exit("Room closed or expired after 30 minutes of inactivity.");
          return;
        }
        delay = 3500;
        O(true);
      }
      if (active) timer = setTimeout(poll, delay);
    }
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [room]);
  useEffect(() => {
    if (follow.current && stream.current)
      stream.current.scrollTop = stream.current.scrollHeight;
  }, [items, filesOnly, outgoing]);
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      notify("Copied");
    } catch {
      notify("Select and copy the text manually.");
    }
  }
  async function download(item) {
    const { ticket } = await post("download", { id: item.id }, room);
    const link = document.createElement("a");
    link.href = api.getUri({ url: root + "download/" + ticket });
    link.download = item.name;
    link.referrerPolicy = "no-referrer";
    link.click();
  }
  function label(id) {
    const role = name(id);
    return (
      (names[id] ? names[id] + " / " + role : role) +
      (id === room.id ? " (you)" : "")
    );
  }
  function rename(e) {
    e.preventDefault();
    run(async () => {
      const updated = await post("name", { name: draft }, room);
      setNames((prev) => ({ ...prev, [room.id]: updated.name }));
      setDraft(null);
    });
  }
  useEffect(() => {
    if (outgoing?.id) I((prev) => mergeItems(prev, [outgoing]));
  }, [outgoing]);
  const files = items.filter((item) => !item.text);
  const visible = filesOnly ? files : items;

  return (
    <>
      {preview && (
        <FilePreview
          room={room}
          item={preview}
          close={() => setPreview(null)}
        />
      )}
      <div className="roomHeading">
        <div>
          <h1>Transfer room</h1>
          <div className="roomKey">
            <code>{room.code}</code>
            <Icon
              label="Copy room code"
              icon={Copy}
              onClick={() => copy(room.code)}
            />
          </div>
        </div>
        <div>
          <button
            className="changeName"
            disabled={busy}
            onClick={() => setDraft(names[room.id] || "")}
          >
            <Pencil size={16} />
            {names[room.id] ? "Edit name" : "Set name"}
          </button>
          {room.host && (
            <button disabled={busy} onClick={() => remember(null)}>
              Back to lobby
            </button>
          )}
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await post(room.host ? "cancel" : "leave", null, room);
                exit(
                  room.host
                    ? "Room closed for everyone."
                    : "You left the room.",
                );
              })
            }
          >
            <LogOut size={16} />
            {room.host ? "End room" : "Leave room"}
          </button>
        </div>
      </div>
      {draft !== null && (
        <form
          className="roomNameForm"
          onSubmit={rename}
          onKeyDown={(e) => {
            if (e.key === "Escape") setDraft(null);
          }}
        >
          <label>
            Display name
            <input
              autoFocus
              maxLength={40}
              placeholder={name(room.id)}
              value={draft}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy}>
            Save name
          </button>
          <button type="button" disabled={busy} onClick={() => setDraft(null)}>
            Cancel
          </button>
          <small>
            Visible to everyone in this room, including on earlier messages.
            Clear to reset.
          </small>
        </form>
      )}
      <div className="roomGrid">
        <section className="conversation">
          <div className="chatTabs">
            <button aria-pressed={!filesOnly} onClick={() => V(false)}>
              <MessagesSquare size={17} />
              All activity
            </button>
            <button aria-pressed={filesOnly} onClick={() => V(true)}>
              <FolderOpen size={17} />
              Files ({files.length})
            </button>
            <small>
              {offline ? "Reconnecting…" : members.length + " active"}
            </small>
          </div>
          <div
            className="chatLog"
            role="log"
            ref={stream}
            onScroll={(e) => {
              const el = e.currentTarget;
              follow.current =
                el.scrollHeight - el.clientHeight - el.scrollTop < 50;
            }}
          >
            {!visible.length &&
              (!outgoing || outgoing.id || (filesOnly && outgoing.text)) && (
                <div className="chatEmpty">
                  <Art />
                  <h3>{filesOnly ? "No files yet" : "Your room is open"}</h3>
                  <p>
                    {filesOnly
                      ? "Attach a file below."
                      : "Share the code above. You can send the first message now."}
                  </p>
                </div>
              )}
            {visible.map((item) => (
              <article
                key={item.id}
                className={item.author === room.id ? "bubble mine" : "bubble"}
              >
                <small>
                  {label(item.author)} ·{" "}
                  {new Date(item.time).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
                {item.body !== undefined ? (
                  <pre>{item.body}</pre>
                ) : (
                  <b>
                    {item.name} · {size(item.size)}
                  </b>
                )}
                <div>
                  {item.body !== undefined && (
                    <Icon
                      label="Copy message"
                      icon={Copy}
                      onClick={() => copy(item.body)}
                    />
                  )}
                  {item.body === undefined && format(item) && (
                    <button
                      className="viewFile"
                      aria-label={"View " + item.name}
                      onClick={() => setPreview(item)}
                    >
                      <Eye size={17} />
                      View
                    </button>
                  )}
                  <Icon
                    label={"Download " + item.name}
                    icon={Download}
                    onClick={() => run(() => download(item))}
                  />
                </div>
              </article>
            ))}
            {outgoing && !outgoing.id && (!filesOnly || !outgoing.text) && (
              <article className="bubble mine" role="status">
                <small>
                  {outgoing.text
                    ? "Sending..."
                    : progress === 100
                      ? "Saving file..."
                      : "Uploading " + (progress || 0) + "%"}
                </small>
                {outgoing.body !== undefined ? (
                  <pre>{outgoing.body}</pre>
                ) : (
                  <b>{outgoing.name}</b>
                )}
              </article>
            )}
          </div>
          {filesOnly && <small>Text messages appear under All activity.</small>}
          {children}
        </section>
        <section className="roomDetails">
          <h3>
            <Users size={18} /> In this room
          </h3>
          <div className="memberList">
            {members.map((id) => (
              <div key={id}>
                <span>{id}</span>
                <bdi>{label(id)}</bdi>
              </div>
            ))}
          </div>
          <h3>
            <FolderOpen size={18} /> Shared files
          </h3>
          <div className="fileList">
            {files.length ? (
              files.map((f) => (
                <div className="sharedFile" key={f.id}>
                  <button onClick={() => run(() => download(f))}>
                    <FileText size={17} />
                    <span>
                      {f.name}
                      <small>
                        {size(f.size)} / {label(f.author)}
                      </small>
                    </span>
                    <Download size={16} />
                  </button>
                  {format(f) && (
                    <Icon
                      icon={Eye}
                      label={"Preview " + f.name}
                      onClick={() => setPreview(f)}
                    />
                  )}
                </div>
              ))
            ) : (
              <small>Files from everyone will appear here.</small>
            )}
          </div>
          <small>
            Anyone with the code can read and post. Only open files you trust.
            Rooms close after 30 minutes of inactivity or when the host ends
            them.
          </small>
        </section>
      </div>
    </>
  );
}
