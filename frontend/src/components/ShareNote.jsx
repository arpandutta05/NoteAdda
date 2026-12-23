import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import DOMPurify from "dompurify";
import { Copy, Share2, MessageCircle, Download } from "lucide-react";
import { Modal, api, download } from "../ui";

const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
function snapshot(title, content) {
  const bytes = new TextEncoder().encode(JSON.stringify([title, content]));
  if (bytes.length > 5700) return "";
  return (
    location.origin +
    "/shared#" +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}
export function SnapshotReader() {
  const { hash } = useLocation();
  try {
    if (hash.length > 8000) throw Error();
    const raw = atob(hash.slice(1).replaceAll("-", "+").replaceAll("_", "/"));
    const [title, content] = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))),
    );
    if (typeof title !== "string" || typeof content !== "string") throw Error();
    const html = DOMPurify.sanitize(content, {
      ALLOWED_TAGS:
        "p br h1 h2 h3 strong em u s ol ul li a pre code blockquote span div hr label input".split(
          " ",
        ),
      ALLOWED_ATTR: ["href", "start", "checked", "disabled", "type"],
      ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
      RETURN_DOM_FRAGMENT: true,
    });
    html.querySelectorAll("input").forEach((el) => {
      el.type = "checkbox";
      el.disabled = true;
    });
    const container = document.createElement("div");
    container.append(html);
    return (
      <article className="reading">
        <small>Shared copy · Read only</small>
        <h2>{title || "Untitled"}</h2>
        <div dangerouslySetInnerHTML={{ __html: container.innerHTML }} />
      </article>
    );
  } catch {
    return (
      <section className="panel">
        This shared link is invalid or incomplete.
      </section>
    );
  }
}

export default function ShareNote({ note, device, close, onChange, plain }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [asLink, mode] = useState(false);
  const title = note.title || "Untitled";
  const description =
    plain ??
    (device
      ? DOMPurify.sanitize(
          note.content.replace(/<br\s*\/?>|<\/(?:p|h[1-3]|pre)>/gi, "\n"),
          { ALLOWED_TAGS: [], RETURN_DOM_FRAGMENT: true },
        ).textContent.trimEnd()
      : (note.plainText ?? ""));
  const text = title + "\n\n" + description;
  const link = device
    ? snapshot(title, note.content)
    : note.shareId
      ? location.origin + "/s/" + note.shareId
      : "";
  const value = asLink ? link : text;
  const whatsapp = "https://wa.me/?text=" + encodeURIComponent(value);
  async function create() {
    setBusy(true);
    try {
      const updated = await api.patch("/notes/" + note._id + "/visibility", {
        visibility: "unlisted",
      });
      onChange(updated);
    } catch {
      setMessage("Could not create link. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    try {
      await navigator.share(asLink ? { title, url: link } : { title, text });
    } catch (e) {
      if (e.name !== "AbortError")
        setMessage("Sharing unavailable. Copy instead.");
    }
  }
  return (
    <Modal
      label="Share note"
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="shareNote">
        <h3>{title}</h3>
        <div className="tools">
          <button
            aria-pressed={!asLink}
            onClick={() => {
              mode(false);
              setMessage("");
            }}
          >
            Send text
          </button>
          <button
            aria-pressed={asLink}
            onClick={() => {
              mode(true);
              setMessage("");
            }}
          >
            Read-only link
          </button>
        </div>
        {asLink ? (
          <>
            {local && (
              <strong>
                This link only opens on this computer. Use Send text to share
                with other devices.
              </strong>
            )}
            {device ? (
              <p>
                {link
                  ? "Anyone with this link can read a fixed copy of your title and note without signing in. The link contains the copy and cannot be revoked."
                  : "This note is too large for a snapshot link. Send the text or download the file."}
              </p>
            ) : link ? (
              <p>
                Anyone with this link can read the note, username and future
                edits without signing in. Revoke access in the editor.
              </p>
            ) : note.isArchived ? (
              <p>Unarchive the note to create a link.</p>
            ) : (
              <>
                <p>
                  Creating an unlisted link lets anyone with it read your note,
                  username, tags, category and future edits without signing in.
                </p>
                <button className="primary" disabled={busy} onClick={create}>
                  Create unlisted link
                </button>
              </>
            )}
            {link && (
              <input
                readOnly
                aria-label="Note link"
                value={link}
                onFocus={(e) => e.target.select()}
              />
            )}
          </>
        ) : (
          <>
            <p>
              Send a copy without changing note visibility. Recipients can read
              it directly in their messaging app.
            </p>
            <textarea
              aria-label="Text to share"
              readOnly
              rows={4}
              value={text}
              onFocus={(e) => e.target.select()}
            />
          </>
        )}
        {value && (
          <div className="tools">
            {whatsapp.length <= 8000 ? (
              <a
                className="primary"
                target="_blank"
                rel="noopener noreferrer"
                href={whatsapp}
              >
                <MessageCircle size={17} />
                WhatsApp
              </a>
            ) : (
              <small>
                Too long for a WhatsApp link. Copy the text or attach the file
                instead.
              </small>
            )}
            {navigator.share && (
              <button onClick={send}>
                <Share2 size={17} />
                More apps
              </button>
            )}
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(value);
                  setMessage("Copied");
                } catch {
                  setMessage("Select the text above to copy it manually.");
                }
              }}
            >
              <Copy size={17} />
              {asLink ? "Copy link" : "Copy text"}
            </button>
            {!asLink && (
              <button onClick={() => download(title + ".txt", text)}>
                <Download size={17} />
                Save TXT
              </button>
            )}
          </div>
        )}
        <small role="status">{message}</small>
      </div>
    </Modal>
  );
}
