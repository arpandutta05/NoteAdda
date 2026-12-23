import express from "express";
import { randomInt } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import {
  read,
  write,
  change,
  nonce,
  digest,
  del,
  get,
  put,
  options,
  paths,
  list,
  fail,
} from "./storage.js";
const r = express.Router();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const key = (code) => "rooms/" + code + ".json";
const idleMs = 30 * 60 * 1000;
async function removeRoom(path, doc) {
  await del(path, { ifMatch: doc.etag });
  const files = await paths("files/" + doc.value.group + "/");
  if (files.length) await del(files);
}
async function readRoom(path) {
  const doc = await read(path);
  if (!doc) return null;
  const room = doc.value;
  const last =
    room.lastActive ??
    Object.values(room.members).reduce((time, m) => Math.max(time, m.seen), 0);
  if (Date.now() - last < idleMs) return doc;
  await removeRoom(path, doc);
  return null;
}
function updateRoom(path, fn) {
  return change(
    path,
    (room) => {
      const result = fn(room);
      room.lastActive = Date.now();
      return result;
    },
    readRoom,
  );
}
// Clean up abandoned rooms even when their members never return.
let nextSweep = 0;
async function sweep() {
  if (Date.now() < nextSweep) return;
  nextSweep = Date.now() + 60000;
  let cursor;
  do {
    const batch = await list({ prefix: "rooms/", cursor });
    const expired = batch.blobs.filter(
      (blob) => new Date(blob.uploadedAt).getTime() <= Date.now() - idleMs,
    );
    if (expired.length) {
      await Promise.allSettled(
        expired.slice(0, 8).map((blob) => readRoom(blob.pathname)),
      );
      return;
    }
    cursor = batch.hasMore ? batch.cursor : null;
  } while (cursor);
}
const presence = new Map();
function recent(id) {
  const now = Date.now();
  for (const [k, t] of presence) if (now - t > 20000) presence.delete(k);
  if (id) presence.set(id, now);
}
r.post("/presence", (req, res) => {
  recent("tab:" + z.uuid().parse(req.body?.id));
  res.json({
    others: [...presence.keys()].filter((k) => k.startsWith("tab:")).length - 1,
  });
});
r.post("/create", async (req, res) => {
  await sweep().catch(() => console.error("Room cleanup unavailable"));
  const code = Array.from(
    { length: 5 },
    () => alphabet[randomInt(alphabet.length)],
  ).join("");
  const token = nonce();
  await write(key(code), {
    group: nonce(),
    lastActive: Date.now(),
    serial: 1,
    members: { [digest(token)]: { id: 1, seen: Date.now() } },
    names: {},
    items: [],
  });
  res.json({ code, token, id: 1, host: true });
});
r.post("/join", async (req, res) => {
  const code = z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{5}$/)
    .parse(req.body?.code);
  const token = nonce();
  const id = await updateRoom(key(code), (room) => {
    room.members[digest(token)] = { id: ++room.serial, seen: Date.now() };
    return room.serial;
  });
  res.json({ code, token, id, host: false });
});
r.get("/download/:ticket", async (req, res) => {
  const ticket = z
    .string()
    .regex(/^[A-Z0-9]{5}-[a-f0-9]{64}$/)
    .parse(req.params.ticket);
  const room = (await readRoom(key(ticket.slice(0, 5))))?.value;
  if (!room) fail(404, "Unavailable");
  const path = "files/" + room.group + "/tickets/" + digest(ticket);
  const grant = await read(path);
  if (!grant || !room.members[grant.value.member]) fail(404, "Unavailable");
  await del(path, { ifMatch: grant.etag });
  const item = room.items[grant.value.id - 1];
  res.attachment(item.name).type("application/octet-stream");
  async function* data() {
    if (item.body !== undefined) {
      yield Buffer.from(item.body);
      return;
    }
    for (const part of item.parts) {
      const result = await get(part, options);
      if (!result) fail(404, "File unavailable");
      yield* result.stream;
    }
  }
  await pipeline(Readable.from(data()), res);
});
r.use((req, res, next) => {
  const code = z
    .string()
    .regex(/^[A-Z0-9]{5}$/)
    .parse(req.get("X-Code"));
  const hash = digest(
    z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .parse(req.get("X-Transfer")),
  );
  req.pathKey = key(code);
  req.memberKey = hash;
  req.code = code;
  req.verify = (room) => {
    const m = room?.members[hash];
    if (!m) fail(404, "Room unavailable");
    recent(hash);
    return m;
  };
  req.modify = (fn) =>
    updateRoom(req.pathKey, (room) => {
      const m = req.verify(room);
      m.seen = Date.now();
      return fn(room, m);
    });
  next();
});
r.post("/status", async (req, res) => {
  const after = z
    .int()
    .min(0)
    .parse(req.body?.after ?? 0);
  const room = (await readRoom(req.pathKey))?.value;
  req.verify(room);
  const members = Object.entries(room.members)
    .filter(([k, m]) => presence.has(k) || m.seen > Date.now() - 20000)
    .map(([, m]) => m.id);
  const items = room.items
    .slice(after, after + 50)
    .map(({ id, author, name, time, text, body, size }) => ({
      id,
      author,
      name,
      time,
      text,
      body,
      size,
    }));
  res.json({
    members,
    items,
    names: room.names,
    more: room.items.length > after + 50,
  });
});
r.post("/name", async (req, res) => {
  const name = z
    .string()
    .trim()
    .max(40)
    .regex(/^[^\p{Cc}\p{Cf}]*$/u)
    .parse(req.body?.name);
  await req.modify((room, m) => {
    room.names[m.id] = name;
  });
  res.json({ name });
});
r.post("/leave", async (req, res) => {
  await req.modify((room, m) => {
    if (m.id === 1) fail(403, "Host must end room");
    delete room.members[req.memberKey];
  });
  res.sendStatus(204);
});
r.post("/cancel", async (req, res) => {
  const doc = await readRoom(req.pathKey);
  if (req.verify(doc?.value).id !== 1)
    fail(403, "Only the host can close the room");
  await removeRoom(req.pathKey, doc);
  res.sendStatus(204);
});
r.post(
  "/upload",
  express.raw({ type: "application/octet-stream", limit: "4mb" }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body)) fail(400, "Expected a file");
    let filename;
    try {
      filename = decodeURIComponent(req.get("X-Name") || "");
    } catch {
      fail(400, "Invalid filename");
    }
    const name = z
      .string()
      .min(1)
      .max(512)
      .regex(/^[^/\\\p{Cc}\p{Cf}]+$/u)
      .parse(filename);
    const text = req.get("X-Text") === "1";
    const upload = z
      .string()
      .regex(/^[a-f0-9-]{36}$/)
      .parse(req.get("X-Upload"));
    const index = z.coerce.number().int().min(0).parse(req.get("X-Part"));
    const last = req.get("X-Final") === "1";
    const inline = text && last && !index && req.body.length <= 8192;
    const receipt = (current, m) =>
      current.items.find((i) => i.author === m.id && i.upload === upload);
    const reply = ({ id, time }) => ({ id, time });
    if (inline) {
      const result = await req.modify((current, m) => {
        const existing = receipt(current, m);
        if (existing) return reply(existing);
        const item = {
          id: current.items.length + 1,
          author: m.id,
          time: Date.now(),
          name,
          text,
          upload,
          size: req.body.length,
          body: req.body.toString("utf8"),
        };
        current.items.push(item);
        return reply(item);
      });
      return res.status(201).json(result);
    }
    const room = (await readRoom(req.pathKey))?.value;
    const member = req.verify(room);
    const completed = receipt(room, member);
    if (completed) return res.json(reply(completed));
    const prefix = "files/" + room.group + "/" + member.id + "/" + upload + "/";
    if (room.uploads?.[prefix]?.parts.length > index)
      return res.json({ pending: true });
    const part = prefix + index + "-" + nonce();
    await put(part, req.body, {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/octet-stream",
    });
    try {
      const result = await req.modify((current, m) => {
        const existing = receipt(current, m);
        if (existing) return { ...reply(existing), duplicate: true };
        current.uploads ??= {};
        let pending = current.uploads[prefix];
        if (pending?.parts.length > index)
          return { pending: true, duplicate: true };
        if (!index) pending = { size: 0, parts: [] };
        if (pending?.parts.length !== index) fail(409, "Upload interrupted");
        pending.size += req.body.length;
        pending.parts.push(part);
        if (!last) {
          current.uploads[prefix] = pending;
          return { pending: true };
        }
        delete current.uploads[prefix];
        const id = current.items.length + 1;
        current.items.push({
          id,
          author: m.id,
          time: Date.now(),
          name,
          text,
          ...pending,
          upload,
        });
        return reply(current.items[id - 1]);
      });
      if (result.duplicate) await del(part);
      res.status(201).json(result);
    } catch (e) {
      if (e.safeStatus === 409 || e.safeStatus === 404) await del(part);
      throw e;
    }
  },
);
r.post("/download", async (req, res) => {
  const id = z.int().positive().parse(req.body?.id);
  const ticket = req.code + "-" + nonce();
  const group = await req.modify((room) => {
    if (!room.items[id - 1]) fail(404, "File unavailable");
    return room.group;
  });
  await write("files/" + group + "/tickets/" + digest(ticket), {
    id,
    member: req.memberKey,
  });
  res.json({ ticket });
});
export default r;
