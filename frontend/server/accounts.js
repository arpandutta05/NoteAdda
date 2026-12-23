import express from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import {
  z,
  username,
  password,
  credentials,
  profile,
  preferences,
  fields,
} from "./validation.js";
import { fail, read, write, change, del, nonce, paths } from "./storage.js";
const r = express.Router();
const account = (name) => "accounts/" + name + ".json";
const marker = (name) => "authors/" + name + ".json";
const cookie = "__Host-noteadda",
  opts = { path: "/", httpOnly: true, secure: true, sameSite: "strict" };
const dummy = bcrypt.hashSync("dummy", 12);
function session(res, user, remember) {
  const seconds = remember ? 2592000 : 28800;
  const value = jwt.sign(
    { sub: user._id, name: user.username, v: user.version },
    process.env.JWT_SECRET,
    { expiresIn: seconds },
  );
  res.cookie(cookie, value, { ...opts, maxAge: seconds * 1000 });
}
function details({ _id, username, displayName, email, avatar, preferences }) {
  return { _id, username, displayName, email, avatar, preferences };
}
r.get("/auth/available", async (req, res) =>
  res.json({
    available: !(await read(account(username.parse(req.query.username)))),
  }),
);
r.post("/auth/register", async (req, res) => {
  const data = credentials
    .extend({ email: profile.shape.email })
    .parse(req.body);
  const user = {
    _id: nonce(),
    username: data.username,
    email: data.email,
    passwordHash: await bcrypt.hash(data.password, 12),
    version: 0,
    preferences: { theme: "system", size: 18, color: "cream", discover: true },
    notes: [],
  };
  await write(account(user.username), user);
  session(res, user, data.remember);
  res.status(201).json(details(user));
});
r.post("/auth/login", async (req, res) => {
  const data = credentials.parse(req.body);
  const user = (await read(account(data.username)))?.value;
  if (
    !(await bcrypt.compare(data.password, user?.passwordHash || dummy)) ||
    !user
  )
    fail(401, "Invalid username or password");
  session(res, user, data.remember);
  res.json(details(user));
});
function auth(req, res, next) {
  let claim;
  try {
    claim = jwt.verify(req.cookies[cookie], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    fail(401, "Sign in required");
  }
  req.key = account(username.parse(claim.name));
  req.check = (user) => {
    if (!user || user._id !== claim.sub || user.version !== claim.v)
      fail(401, "Sign in required");
    return user;
  };
  req.load = async () => req.check((await read(req.key))?.value);
  req.update = (fn) => change(req.key, (u) => fn(req.check(u)));
  next();
}
r.use(["/notes", "/users", "/auth"], auth);
r.get(["/auth/me", "/users/profile"], async (req, res) =>
  res.json(details(await req.load())),
);
r.post("/auth/logout", async (req, res) => {
  await req.update((u) => {
    u.version++;
  });
  res.clearCookie(cookie, opts).sendStatus(204);
});
async function verify(req) {
  const doc = await read(req.key);
  const user = req.check(doc?.value);
  if (
    !(await bcrypt.compare(
      password.parse(req.body?.current),
      user.passwordHash,
    ))
  )
    fail(403, "Incorrect password");
  return doc;
}
r.patch("/auth/password", async (req, res) => {
  const doc = await verify(req);
  doc.value.passwordHash = await bcrypt.hash(
    password.parse(req.body.password),
    12,
  );
  doc.value.version++;
  await write(req.key, doc.value, doc.etag);
  session(res, doc.value, false);
  res.sendStatus(204);
});
r.delete("/users/account", async (req, res) => {
  const doc = await verify(req);
  z.literal(doc.value.username).parse(req.body.confirm);
  if (doc.value.listed) await del(marker(doc.value.username));
  await del(req.key, { ifMatch: doc.etag });
  res.clearCookie(cookie, opts).sendStatus(204);
});
for (const key of ["profile", "preferences"])
  r.patch("/users/" + key, async (req, res) => {
    const data = (key === "profile" ? profile : preferences).parse(req.body);
    res.json(
      await req.update((u) => {
        Object.assign(key === "profile" ? u : u.preferences, data);
        return details(u);
      }),
    );
  });
function page(req, rows, shared = false) {
  const { page, q, tag, category, sort, view } = z
    .object({
      page: z.coerce.number().int().positive().default(1),
      q: z.string().max(100).default(""),
      tag: z.string().optional(),
      category: z.string().optional(),
      sort: z.string().optional(),
      view: z.string().optional(),
    })
    .parse(req.query);
  const hits = rows.filter((n) => {
    if (
      !shared &&
      view !== "Export" &&
      (n.isDeleted !== (view === "Trash") ||
        (!n.isDeleted && n.isArchived !== (view === "Archive")) ||
        (view === "Pinned" && !n.isPinned) ||
        (view === "Favorites" && !n.isFavorite))
    )
      return false;
    return (
      (!tag || n.tags.includes(tag)) &&
      (!category || n.category === category) &&
      [n.title, n.plainText, n.category, ...n.tags]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase())
    );
  });
  hits.sort((a, b) =>
    sort === "title"
      ? a.title.localeCompare(b.title)
      : a.updatedAt.localeCompare(b.updatedAt) * (sort === "old" ? 1 : -1),
  );
  return {
    items: hits.slice(12 * (page - 1), 12 * page),
    more: hits.length > 12 * page,
  };
}
r.get("/notes", async (req, res) =>
  res.json(page(req, (await req.load()).notes)),
);
r.get("/notes/filters", async (req, res) => {
  const { notes } = await req.load();
  res.json({
    tags: [...new Set(notes.flatMap((n) => n.tags))],
    categories: [...new Set(notes.map((n) => n.category))],
  });
});
r.post("/notes", async (req, res) => {
  const time = new Date().toISOString();
  const note = {
    _id: nonce(),
    title: "",
    content: "",
    plainText: "",
    tags: [],
    category: "",
    color: "cream",
    isPinned: false,
    isFavorite: false,
    isDeleted: false,
    isArchived: false,
    visibility: "private",
    createdAt: time,
    updatedAt: time,
    ...fields(req.body),
  };
  await req.update((u) => {
    u.notes.push(note);
  });
  res.status(201).json(note);
});
function owned(u, id) {
  const n = u.notes.find((n) => n._id === id);
  if (!n) fail(404, "Note unavailable");
  return n;
}
r.get("/notes/:id", async (req, res) =>
  res.json(owned(await req.load(), req.params.id)),
);
function revoke(n) {
  delete n.shareId;
  n.publishedAt = null;
  n.visibility = "private";
}
for (const [method, suffix] of [
  ["patch", ""],
  ["delete", ""],
  ["patch", "/visibility"],
  ["patch", "/restore"],
  ["delete", "/permanent"],
]) {
  r[method]("/notes/:id" + suffix, async (req, res) => {
    const data = method === "patch" && !suffix ? fields(req.body) : null;
    const visibility =
      suffix === "/visibility"
        ? z.enum(["public", "unlisted", "private"]).parse(req.body?.visibility)
        : null;
    if (visibility === "public") {
      const u = await req.load();
      owned(u, req.params.id);
      if (!u.listed && !(await read(marker(u.username))))
        await write(marker(u.username), {});
    }
    const result = await req.update((u) => {
      const n = owned(u, req.params.id);
      if (n.isDeleted !== (suffix === "/restore" || suffix === "/permanent"))
        fail(404, "Note unavailable");
      n.updatedAt = new Date().toISOString();
      if (suffix === "/permanent")
        u.notes = u.notes.filter((item) => item !== n);
      else if (suffix === "/restore") {
        n.isDeleted = false;
        n.deletedAt = null;
      } else if (method === "delete") {
        n.isDeleted = true;
        n.deletedAt = n.updatedAt;
        revoke(n);
      } else if (visibility) {
        if (n.isArchived) fail(404, "Archived");
        revoke(n);
        if (visibility !== "private") {
          n.visibility = visibility;
          n.publishedAt = n.updatedAt;
          n.shareId = u.username + "." + nonce();
          if (visibility === "public") u.listed = true;
        }
      } else {
        Object.assign(n, data);
        if (n.isArchived) revoke(n);
      }
      return n;
    });
    res.json(result);
  });
}
function published(u, shareId) {
  if (!u) return [];
  return u.notes
    .filter(
      (n) =>
        !n.isArchived &&
        !n.isDeleted &&
        n.visibility !== "private" &&
        (shareId ? n.shareId === shareId : n.visibility === "public"),
    )
    .map(
      ({
        title,
        content,
        plainText,
        color,
        category,
        tags,
        shareId,
        publishedAt,
        updatedAt,
      }) => ({
        title,
        content,
        plainText,
        color,
        category,
        tags,
        shareId,
        publishedAt,
        updatedAt,
        author: u.username,
      }),
    );
}
r.get("/public/notes/:id", async (req, res) => {
  const id = z
    .string()
    .regex(/^[a-z0-9_]{3,30}\.[a-f0-9]{64}$/)
    .parse(req.params.id);
  const [note] = published((await read(account(id.split(".")[0])))?.value, id);
  if (!note) fail(404, "Note unavailable");
  res.json(note);
});
r.get(["/public/notes", "/public/users/:username"], async (req, res) => {
  const names = req.params.username
    ? [username.parse(req.params.username)]
    : (await paths("authors/")).map((p) => p.slice(8, -5));
  const notes = [];
  for (let i = 0; i < names.length; i += 6) {
    const batch = await Promise.all(
      names
        .slice(i, i + 6)
        .map(async (name) => published((await read(account(name)))?.value)),
    );
    notes.push(...batch.flat());
  }
  res.json(page(req, notes, true));
});
export default r;
