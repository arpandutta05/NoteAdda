import DOMPurify from "dompurify";
import { toast } from "./ui";
export const deviceUser = {
  _id: "device",
  device: true,
  username: "Device",
  preferences: { size: 18, color: "cream" },
};
const prefix = "folio.device.";
function read(id) {
  const note = JSON.parse(localStorage.getItem(prefix + id));
  if (!note) throw new Error("Missing device note");
  return note;
}
function store(note) {
  const doc = new DOMParser().parseFromString(
    DOMPurify.sanitize(note.content),
    "text/html",
  );
  note.plainText = doc.body.textContent;
  note.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(prefix + note._id, JSON.stringify(note));
  } catch (e) {
    toast("Browser storage is full or unavailable. Export your note.");
    throw e;
  }
  return note;
}
export const deviceApi = {
  async get(path, { params } = {}) {
    const all = Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => read(k.slice(prefix.length)));
    if (path === "/notes/filters")
      return {
        categories: [...new Set(all.map((n) => n.category))],
        tags: [...new Set(all.flatMap((n) => n.tags))],
      };
    const { page, view, q, sort, tag, category } = params;
    const notes = all.filter(
      (n) =>
        n.isDeleted === (view === "Trash") &&
        (n.isDeleted || n.isArchived === (view === "Archive")) &&
        (view !== "Favorites" || n.isFavorite) &&
        (view !== "Pinned" || n.isPinned) &&
        (!tag || n.tags.includes(tag)) &&
        (!category || n.category === category) &&
        [n.title, n.plainText, n.category, ...n.tags]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    );
    notes.sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : a.updatedAt.localeCompare(b.updatedAt) * (sort === "old" ? 1 : -1),
    );
    return {
      items: notes.slice((page - 1) * 12, page * 12),
      more: notes.length > page * 12,
    };
  },
  async post(path, data) {
    if (path !== "/notes") throw Error();
    return store({
      title: "",
      content: "",
      tags: [],
      category: "",
      isDeleted: false,
      isArchived: false,
      isFavorite: false,
      isPinned: false,
      ...data,
      _id: crypto.randomUUID(),
      visibility: "private",
      createdAt: new Date().toISOString(),
    });
  },
  async patch(path, data) {
    const [, , id, action] = path.split("/");
    if (action && action !== "restore") throw Error();
    return store({
      ...read(id),
      ...data,
      ...(action ? { isDeleted: false } : {}),
    });
  },
  async delete(path) {
    const [, , id, action] = path.split("/");
    const n = read(id);
    if (action === "permanent" && n.isDeleted)
      localStorage.removeItem(prefix + id);
    else store({ ...n, isDeleted: true });
  },
};
