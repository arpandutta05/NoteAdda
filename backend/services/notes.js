const Note = require("../models/Note"),
  sanitize = require("sanitize-html"),
  { decode } = require("he");
const { note, z } = require("../validators");
function fields(body) {
  const data = note.parse(body);
  if (data.content !== undefined) {
    data.content = sanitize(data.content, {
      allowedTags:
        "p br h1 h2 h3 h4 h5 h6 strong em u s ol ul li a pre code blockquote label input span div hr".split(
          " ",
        ),
      allowedAttributes: {
        a: ["href"],
        ul: ["data-type"],
        li: ["data-type", "data-checked"],
        input: ["type", "checked", "disabled"],
        ol: ["start"],
        p: ["style"],
        h1: ["style"],
        h2: ["style"],
        h3: ["style"],
      },
      allowedStyles: {
        "*": { "text-align": [/^(left|right|center|justify)$/] },
      },
      allowedSchemes: ["http", "https", "mailto"],
      allowProtocolRelative: false,
      transformTags: {
        input: (_, a) => ({
          tagName: "input",
          attribs: {
            type: "checkbox",
            disabled: "disabled",
            ...("checked" in a ? { checked: "checked" } : {}),
          },
        }),
      },
    });
    data.plainText = decode(
      data.content
        .replace(/<\/(p|li|h[1-6]|pre)>|<br\s*\/?>/g, "\n")
        .replace(/<[^>]*>/g, ""),
    ).trim();
  }
  return data;
}
const visible = { isDeleted: false, isArchived: false, visibility: "public" };
const projection =
  "-_id title content plainText color tags category shareId publishedAt updatedAt userId";
async function list(req, res, filter, shared = false) {
  const { page, q, tag, category, sort, view } = z
    .object({
      page: z.coerce.number().int().min(1).max(100000).default(1),
      q: z.string().max(100).default(""),
      tag: z.string().max(32).optional(),
      category: z.string().max(50).optional(),
      sort: z.enum(["new", "old", "title"]).default("new"),
      view: z
        .enum([
          "All notes",
          "Pinned",
          "Favorites",
          "Archive",
          "Trash",
          "Recent",
          "Export",
        ])
        .default("All notes"),
    })
    .parse(req.query);
  if (!shared && view !== "Export") {
    filter.isDeleted = view === "Trash";
    if (!filter.isDeleted) filter.isArchived = view === "Archive";
    if (view === "Pinned") filter.isPinned = true;
    if (view === "Favorites") filter.isFavorite = true;
  }
  if (tag) filter.tags = tag;
  if (category) filter.category = category;
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = ["title", "plainText", "tags", "category"].map((k) => ({
      [k]: regex,
    }));
  }
  const order =
    sort === "title" ? { title: 1 } : { updatedAt: sort === "old" ? 1 : -1 };
  const query = Note.find(filter)
    .sort({ ...order, _id: 1 })
    .skip((page - 1) * 12)
    .limit(13)
    .maxTimeMS(5000);
  if (shared) query.select(projection).populate("userId", "username -_id");
  const rows = await query.lean();
  res.json({
    more: rows.length > 12,
    items: rows
      .slice(0, 12)
      .filter((n) => !shared || n.userId)
      .map((n) => (shared ? publish(n) : n)),
  });
}
function publish({ userId, ...note }) {
  return { ...note, author: userId.username };
}
module.exports = { list, fields, visible, projection, publish };
