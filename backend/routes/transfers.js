const express = require("express");
const { randomInt } = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const { z } = require("zod");
const { pipeline } = require("node:stream/promises");
const fs = require("node:fs");
module.exports = function transfers(directory) {
  const r = express.Router(),
    presence = new Map(),
    tickets = new Map();
  const store = require("../services/roomStore")(directory);
  const throttle = rateLimit({ limit: 15, windowMs: 60000 });
  const guesses = rateLimit({
    limit: 8,
    windowMs: 60000,
    skipSuccessfulRequests: true,
    message: { error: "Too many incorrect codes. Try again in a minute." },
  });
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function sweep() {
    store.expire();
    for (const [key, t] of tickets)
      if (!store.exists(t.code)) tickets.delete(key);
    const now = Date.now();
    for (const [key, time] of presence) if (time <= now) presence.delete(key);
  }
  setInterval(sweep, 3000).unref();
  r.use((req, res, next) => {
    sweep();
    next();
  });
  r.post("/presence", (req, res) => {
    const id = z.uuid().parse(req.body?.id);
    presence.set(id, Date.now() + 16000);
    res.json({ others: presence.size - 1 });
  });

  r.post("/create", throttle, (req, res) => {
    let code;
    do {
      code = Array.from(
        { length: 5 },
        () => alphabet[randomInt(alphabet.length)],
      ).join("");
    } while (store.exists(code));
    res.json(store.enter(code, true));
  });
  r.post("/join", guesses, (req, res) => {
    const code = z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{5}$/)
      .parse(req.body?.code);
    if (!store.exists(code))
      return res.status(404).json({ error: "Room unavailable" });
    res.json(store.enter(code));
  });
  function access(req, res, next) {
    const code = req.get("X-Code"),
      key = req.get("X-Transfer");
    const member = code && key && store.getMember(code, key);
    if (!member)
      return res.status(404).json({ error: "Room closed or unavailable" });
    req.code = code;
    req.member = member;
    store.touch(code, key);
    next();
  }
  r.post("/status", access, (req, res) =>
    res.json(
      store.status(
        req.code,
        z
          .int()
          .min(0)
          .parse(req.body?.after ?? 0),
      ),
    ),
  );
  r.post("/name", access, (req, res) => {
    const parsed = z
      .strictObject({
        name: z
          .string()
          .trim()
          .max(40)
          .regex(/^[^\p{Cc}\p{Cf}]*$/u),
      })
      .safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: "Use up to 40 visible characters." });
    store.activity(req.code);
    store.rename(req.code, req.member.id, parsed.data.name);
    res.json({ name: parsed.data.name });
  });
  r.post("/leave", access, (req, res) => {
    if (req.member.id === 1) return res.sendStatus(403);
    store.leave(req.code, req.get("X-Transfer"));
    for (const [key, t] of tickets)
      if (t.key === req.get("X-Transfer")) tickets.delete(key);
    res.sendStatus(204);
  });
  r.post("/cancel", access, async (req, res) => {
    if (req.member.id !== 1) return res.sendStatus(403);
    for (const [key, t] of tickets)
      if (t.code === req.code) tickets.delete(key);
    await store.end(req.code);
    res.sendStatus(204);
  });
  r.post("/upload", access, async (req, res) => {
    if (!req.is("application/octet-stream")) return res.sendStatus(415);
    let name;
    try {
      name = decodeURIComponent(req.get("X-Name") || "");
    } catch {
      return res.sendStatus(400);
    }
    name = z
      .string()
      .min(1)
      .regex(/^[^/\\\p{Cc}\p{Cf}]+$/u)
      .parse(name);
    store.activity(req.code);
    const file = store.token(),
      target = store.filePath(file);
    const output = fs.createWriteStream(target, { flags: "wx", mode: 0o600 });
    let stored = false,
      opened = false;
    output.once("open", () => {
      opened = true;
    });
    try {
      await pipeline(req, output);
      const member = store.getMember(req.code, req.get("X-Transfer"));
      if (!member) return res.sendStatus(404);
      store.activity(req.code);
      const item = store.add(req.code, {
        author: member.id,
        name,
        text: req.get("X-Text") === "1",
        size: output.bytesWritten,
        file,
      });
      stored = true;
      res.status(201).json(item);
    } catch (error) {
      if (!res.destroyed && error.code === "ENOSPC")
        return res.status(507).json({ error: "Server disk is full." });
      throw error;
    } finally {
      if (!stored && opened) await fs.promises.rm(target, { force: true });
    }
  });
  function file(req, res, next) {
    const id = z.int().min(1).parse(req.body?.id);
    req.item = store.fileFor(req.code, id);
    if (!req.item) return res.sendStatus(404);
    store.activity(req.code);
    next();
  }
  function send(req, res) {
    res.set("Cache-Control", "no-store");
    res.type("application/octet-stream");
    res.download(store.filePath(req.item.file), req.item.name, {
      dotfiles: "allow",
    });
  }
  r.post("/receive", access, file, send);
  r.post("/download", access, file, (req, res) => {
    const ticket = store.token();
    tickets.set(ticket, {
      key: req.get("X-Transfer"),
      code: req.code,
      item: req.item,
    });
    res.json({ ticket });
  });
  r.get("/download/:ticket", (req, res) => {
    const t = tickets.get(req.params.ticket);
    if (!t || !store.getMember(t.code, t.key)) return res.sendStatus(404);
    tickets.delete(req.params.ticket);
    req.item = t.item;
    send(req, res);
  });
  return r;
};
