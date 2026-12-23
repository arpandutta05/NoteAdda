import React, { useState, useLayoutEffect, useRef } from "react";
import { Move, Plus, Grid2X2, Lock, Globe, Link2 } from "lucide-react";
import { colors, toast } from "../ui";

const height = 242,
  gap = 28;
const bound = (v, max) => Math.max(14, Math.min(v, max));
function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}
function arrange(notes, saved, width, size, columns) {
  const placed = {};
  const step = (width - 32 + gap) / columns;
  const limit = width - size - 16;
  for (const { _id: id } of notes) {
    const pos = saved[id];
    if (pos) placed[id] = { ...pos, x: bound(pos.x * limit, limit) };
  }
  let slot = 0;
  for (const { _id: id } of notes) {
    if (placed[id]) continue;
    let x, y;
    do {
      x = 16 + (slot % columns) * step + (step - gap - size) / 2;
      y = 26 + Math.floor(slot / columns) * (height + gap);
      slot++;
    } while (
      Object.values(placed).some(
        (p) => Math.abs(p.x - x) < size + 8 && Math.abs(p.y - y) < height + 10,
      )
    );
    placed[id] = { x, y, z: 1 };
  }
  return placed;
}
export default function StickyBoard({
  notes,
  owner,
  actions,
  edit,
  create,
  filtered,
}) {
  const board = useRef(),
    drag = useRef(),
    skip = useRef(false);
  const [width, W] = useState(0),
    [moving, M] = useState(null),
    [preview, P] = useState(null);
  const columns = Math.max(1, Math.floor((width - 4) / 264));
  const size = Math.min(
    width < 420 ? 244 : 272,
    (width - 32 + gap) / columns - gap,
  );
  const key = "notefolio:board:" + owner + ":" + columns;
  const [saved, setSaved] = useState({});
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      W(entry.contentRect.width),
    );
    observer.observe(board.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    setSaved(load(key));
    M(null);
    P(null);
    drag.current = null;
  }, [key]);
  const layout = arrange(notes, saved, width, size, columns);
  const maxX = Math.max(16, width - size - 16);
  const depth = Math.max(
    520,
    ...Object.values(layout).map((p) => p.y + height + 70),
  );
  function persist(next) {
    setSaved(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      toast("Position saved for this session only");
    }
  }
  function place(id, x, y) {
    const next = { ...saved };
    for (const [k, p] of Object.entries(layout))
      next[k] = { x: p.x / maxX, y: p.y, z: p.z };
    next[id] = {
      x: bound(x, maxX) / maxX,
      y: bound(y, board.current.clientHeight - height - 14),
      z: Math.max(1, ...Object.values(layout).map((p) => p.z)) + 1,
    };
    persist(next);
    M(null);
    P(null);
  }
  function start(e, id) {
    if (moving || !e.isPrimary || e.button !== 0 || e.target.closest(".tools"))
      return;
    skip.current = false;
    drag.current = {
      id,
      x: e.clientX,
      y: e.clientY,
      pointer: e.pointerId,
      origin: layout[id],
      depth: board.current.clientHeight,
      scroll: window.scrollY,
    };
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y + window.scrollY - d.scroll;
    if (!d.next && Math.hypot(dx, dy) < 6) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    d.next = {
      id: d.id,
      x: bound(d.origin.x + dx, maxX),
      y: bound(d.origin.y + dy, d.depth - height - 14),
    };
    P(d.next);
  }
  function finish(e) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (d.next) {
      skip.current = true;
      place(d.id, d.next.x, d.next.y);
      setTimeout(() => {
        skip.current = false;
      }, 350);
    }
  }
  function tap(e) {
    if (skip.current && e.detail) {
      skip.current = false;
      e.stopPropagation();
      return;
    }
    if (!moving) return;
    e.stopPropagation();
    if (!e.target.closest(".moveNote[aria-pressed=true]")) {
      const rect = board.current.getBoundingClientRect();
      place(
        moving,
        e.clientX - rect.left - size / 2,
        e.clientY - rect.top - height / 2,
      );
    } else M(null);
  }
  function keyboard(e, id) {
    if (e.key === "Escape") {
      M(null);
      return;
    }
    const delta = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    const step = e.shiftKey ? 50 : 12;
    place(id, layout[id].x + step * delta[0], layout[id].y + step * delta[1]);
  }
  return (
    <div
      className="boardWrap"
      onKeyDown={(e) => {
        if (e.key === "Escape") M(null);
      }}
    >
      <div className="boardBar">
        <div className="paperPalette" aria-label="Create a colored note">
          {colors.map((c) => (
            <button
              key={c}
              className={c}
              title={"New " + c + " note"}
              aria-label={"New " + c + " note"}
              onClick={() => create({ color: c })}
            >
              <Plus size={15} />
            </button>
          ))}
        </div>
        {notes.length > 0 && (
          <button
            className="tidy"
            onClick={() => {
              M(null);
              const next = { ...saved };
              for (const n of notes) delete next[n._id];
              persist(next);
            }}
          >
            <Grid2X2 size={15} />
            Tidy up
          </button>
        )}
      </div>
      {notes.length > 0 && (
        <div className="boardHint" role="status">
          {moving ? (
            <>
              Tap anywhere on the board to place your note.{" "}
              <button onClick={() => M(null)}>Cancel</button>
            </>
          ) : (
            "Drag a note or tap its move icon, then tap a spot."
          )}
        </div>
      )}
      <div
        ref={board}
        className={"board" + (moving ? " placing" : "")}
        style={{ height: depth }}
        onClickCapture={tap}
      >
        {!notes.length && (
          <div className="boardEmpty">
            <div className="paperStack">
              <button
                className="cream"
                onClick={() => create()}
                aria-label="New sticky note"
              >
                <Plus size={32} />
              </button>
            </div>
            <h3>{filtered ? "No matching notes" : "Your board is ready"}</h3>
            <button onClick={() => create()}>Write a note</button>
          </div>
        )}
        {width > 0 &&
          notes.map((n, i) => {
            const id = n._id,
              active = preview?.id === id,
              pos = active ? preview : layout[id];
            const Privacy =
              n.visibility === "public"
                ? Globe
                : n.visibility === "unlisted"
                  ? Link2
                  : Lock;
            return (
              <article
                key={id}
                className={
                  "sticky card " +
                  n.color +
                  (active ? " dragging" : "") +
                  (moving === id ? " selected" : "")
                }
                style={{
                  left: pos.x,
                  top: pos.y,
                  width: size,
                  height,
                  zIndex:
                    active || moving === id
                      ? 2147483646
                      : Math.min(pos.z, 2000000000),
                  "--tilt": [-1.6, 1.3, -0.8, 1.8][i % 4] + "deg",
                }}
                onPointerDown={(e) => start(e, id)}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={() => {
                  P(null);
                  drag.current = null;
                }}
              >
                <div className="paperHeader">
                  <button
                    className="moveNote"
                    aria-label={"Move " + (n.title || "Untitled")}
                    title="Move note · tap or use arrow keys"
                    aria-pressed={moving === id}
                    onClick={() => M(id)}
                    onKeyDown={(e) => keyboard(e, id)}
                  >
                    <Move size={17} />
                  </button>
                  <span title={n.visibility}>
                    <Privacy size={14} />{" "}
                    {new Date(n.updatedAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>
                <button className="open" onClick={() => edit(n)}>
                  <h3>{n.title || "Untitled"}</h3>
                  <p>{n.plainText.slice(0, 350)}</p>
                  <small>
                    {[n.category, ...n.tags.map((t) => "#" + t)]
                      .filter(Boolean)
                      .join("  ")}
                  </small>
                </button>
                {actions(n)}
              </article>
            );
          })}
      </div>
    </div>
  );
}
