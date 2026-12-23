import React, { useState, useRef, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import TextAlign from "@tiptap/extension-text-align";
import {
  Share2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  ListChecks,
  Heading2,
  Code,
  Quote,
  Link2,
  Undo2,
  Redo2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize,
  Minimize,
  BookOpen,
  Copy,
  Pencil,
} from "lucide-react";
import { deviceApi } from "../device";
import {
  api as cloudApi,
  Modal,
  Swatches,
  Icon,
  confirmAction,
  download,
} from "../ui";
import ShareNote from "./ShareNote";
const commands = [
  [Bold, "toggleBold"],
  [Italic, "toggleItalic"],
  [Underline, "toggleUnderline"],
  [Strikethrough, "toggleStrike"],
  [Heading2, "toggleHeading", { level: 2 }],
  [AlignLeft, "setTextAlign", "left"],
  [AlignCenter, "setTextAlign", "center"],
  [AlignRight, "setTextAlign", "right"],
  [List, "toggleBulletList"],
  [ListOrdered, "toggleOrderedList"],
  [ListChecks, "toggleTaskList"],
  [Code, "toggleCodeBlock"],
  [Quote, "toggleBlockquote"],
  [Undo2, "undo"],
  [Redo2, "redo"],
];
export default function NoteEditor({ note, user, close }) {
  const [sharing, setSharing] = useState(false);
  const api = user.device ? deviceApi : cloudApi;
  const { title, category, color, content, tags } = note;
  const draftKey = "folio:" + user._id + ":" + note._id;
  const draft = useRef({
    title,
    category,
    color,
    content,
    tags: tags.join(", "),
  });
  const [data, D] = useState(draft.current),
    [status, S] = useState("Saved"),
    [share, H] = useState(note),
    [read, R] = useState(false),
    [full, F] = useState(false),
    [link, L] = useState(null);
  const dirty = useRef(false),
    saving = useRef(),
    timer = useRef(),
    base = "/notes/" + note._id;
  function update(changes) {
    draft.current = { ...draft.current, ...changes };
    D(draft.current);
    dirty.current = true;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft.current));
    } catch {
      /* Storage may be disabled. */
    }
    S("Unsaved");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 800);
  }
  async function save() {
    if (saving.current) return saving.current;
    saving.current = (async () => {
      try {
        while (dirty.current) {
          const current = draft.current;
          S("Saving…");
          await api.patch(base, {
            ...current,
            tags: current.tags
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
          });
          dirty.current = current !== draft.current;
        }
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          /* Storage may be disabled. */
        }
        S("Saved");
        return true;
      } catch {
        S("Save failed · check connection and field limits");
        return false;
      }
    })();
    try {
      return await saving.current;
    } finally {
      saving.current = null;
    }
  }
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false },
        heading: { levels: [1, 2, 3] },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TaskList,
      TaskItem,
    ],
    content,
    editorProps: {
      attributes: { "aria-label": "Note content", role: "textbox" },
    },
    onUpdate: ({ editor }) => update({ content: editor.getHTML() }),
  });
  useEffect(() => {
    const unload = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (document.querySelectorAll("dialog[open]").length === 1)
          saveAndClose();
      }
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (!editor) return;
    let recovered;
    try {
      recovered = JSON.parse(sessionStorage.getItem(draftKey));
    } catch {
      return;
    }
    if (recovered)
      confirmAction(
        "Recover draft",
        "Restore the unsaved text from this tab? This replaces the current version.",
        () => {
          editor.commands.setContent(recovered.content, { emitUpdate: false });
          update(recovered);
        },
      );
  }, [editor]);
  async function saveAndClose() {
    if (await save()) close();
  }
  async function exit() {
    if (await save()) close();
    else
      confirmAction(
        "Discard changes",
        "Recent changes have not been saved.",
        () => {
          sessionStorage.removeItem(draftKey);
          close();
        },
      );
  }
  function visibility(value) {
    const run = async () => {
      if (await save())
        try {
          H(await api.patch(base + "/visibility", { visibility: value }));
        } catch {
          S("Sharing update failed");
        }
    };
    if (value === "private") run();
    else
      confirmAction(
        value === "public" ? "Publish note" : "Create link",
        (value === "public"
          ? "Everyone can discover this note"
          : "Anyone with the link can read this note") +
          " and see your username and future edits. Any old link will stop working.",
        run,
      );
  }
  if (!editor) return null;
  const text = editor.getText();
  const field = (key, label, max) => (
    <input
      aria-label={label}
      placeholder={label}
      maxLength={max}
      value={data[key]}
      onChange={(e) => update({ [key]: e.target.value })}
    />
  );
  async function exportAs(type) {
    if (type === "PDF") {
      const page = document.createElement("article");
      page.className = "printable";
      const heading = document.createElement("h1");
      heading.textContent = data.title;
      page.append(heading, editor.view.dom.cloneNode(true));
      document.body.append(page);
      try {
        window.print();
      } finally {
        page.remove();
      }
      return;
    }

    const body =
      type === "md"
        ? new (await import("turndown")).default().turndown(editor.getHTML())
        : text;
    download(
      (data.title || "Untitled") + "." + type,
      (type === "md" ? "# " : "") + data.title + "\n\n" + body,
    );
  }
  return (
    <Modal label={read ? "Reading" : "Edit note"} close={exit}>
      <section className={"editor " + data.color + (full ? " full" : "")}>
        <div className="tools">
          <small role="status">{status}</small>
          <span className="grow" />
          <button onClick={saveAndClose}>Save</button>
          <button
            onClick={async () => {
              if (await save()) setSharing(true);
            }}
          >
            <Share2 size={17} />
            Share
          </button>
          <Icon
            icon={read ? Pencil : BookOpen}
            label={read ? "Edit" : "Read"}
            onClick={() => {
              editor.setEditable(read, false);
              R(!read);
            }}
          />
          <Icon
            icon={full ? Minimize : Maximize}
            label="Full screen"
            onClick={() => F(!full)}
          />
          <Icon
            icon={Copy}
            label="Copy text"
            onClick={() => {
              navigator.clipboard.writeText(text).then(
                () => S("Text copied"),
                () => S("Clipboard unavailable"),
              );
            }}
          />
          {["txt", "md", "PDF"].map((t) => (
            <button key={t} onClick={() => exportAs(t)}>
              {t === "PDF" ? "Print / PDF" : t.toUpperCase()}
            </button>
          ))}
        </div>
        {read ? (
          <h2>{data.title}</h2>
        ) : (
          <>
            {field("title", "Untitled", 200)}
            <div className="tools toolbar">
              {commands.map(([I, command, arg]) => (
                <Icon
                  key={command + arg}
                  icon={I}
                  label={
                    typeof arg === "string"
                      ? arg
                      : command.replace(/([A-Z])/g, " $1")
                  }
                  onClick={() => editor.chain().focus()[command](arg).run()}
                />
              ))}
              <Icon
                label="Hyperlink"
                icon={Link2}
                onClick={() => L(editor.getAttributes("link").href || "")}
              />
            </div>
          </>
        )}
        <div style={{ fontSize: user.preferences.size }}>
          <EditorContent editor={editor} />
        </div>
        <small>
          {text.trim() ? text.trim().split(/\s+/).length : 0} words ·{" "}
          {text.length} characters
        </small>
        {!read && (
          <>
            <div className="tools meta">
              {field("category", "Category", 50)}
              {field("tags", "Tags, comma separated", 660)}
            </div>
            <Swatches
              value={data.color}
              onChange={(color) => update({ color })}
            />
            {!user.device && !note.isArchived && (
              <div className="tools">
                <select
                  aria-label="Visibility"
                  value={share.visibility}
                  onChange={(e) => visibility(e.target.value)}
                >
                  <option value="private">Private</option>
                  <option value="unlisted">Unlisted</option>
                  {(user.preferences.discover ||
                    share.visibility === "public") && (
                    <option value="public">Public</option>
                  )}
                </select>
                {share.shareId && (
                  <>
                    <button
                      onClick={() =>
                        navigator.clipboard
                          .writeText(location.origin + "/s/" + share.shareId)
                          .then(
                            () => S("Link copied"),
                            () => S("Clipboard unavailable"),
                          )
                      }
                    >
                      Copy link
                    </button>
                    <button onClick={() => visibility("private")}>
                      Revoke
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
        {sharing && (
          <ShareNote
            note={{ ...share, title: data.title, content: data.content }}
            plain={text}
            device={user.device}
            close={() => setSharing(false)}
            onChange={H}
          />
        )}
        {link !== null && (
          <Modal label="Hyperlink" close={() => L(null)}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const chain = editor.chain().focus().extendMarkRange("link");
                if (link) chain.setLink({ href: link }).run();
                else chain.unsetLink().run();
                L(null);
              }}
            >
              <input
                aria-label="Link address"
                type="url"
                pattern="https?://.+"
                placeholder="https://… (clear to remove)"
                value={link}
                onChange={(e) => L(e.target.value)}
              />
              <button>Apply</button>
            </form>
          </Modal>
        )}
      </section>
    </Modal>
  );
}
