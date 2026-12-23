const fs = require("node:fs");
const path = require("node:path");
const { randomBytes, createHash } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const token = () => randomBytes(32).toString("hex");
const hash = (key) => createHash("sha256").update(key).digest("hex");
module.exports = function roomStore(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(dir, "rooms.sqlite"));
  db.exec(`
 PRAGMA foreign_keys = ON;
 PRAGMA secure_delete = ON;
 CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, serial INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS members (key TEXT PRIMARY KEY, code TEXT REFERENCES rooms ON DELETE CASCADE, id INTEGER, seen INTEGER);
 CREATE INDEX IF NOT EXISTS active ON members(code,seen);
 CREATE TABLE IF NOT EXISTS room_names (code TEXT REFERENCES rooms ON DELETE CASCADE, id INTEGER, displayName TEXT NOT NULL, PRIMARY KEY(code,id));
 CREATE TABLE IF NOT EXISTS items (code TEXT REFERENCES rooms ON DELETE CASCADE, id INTEGER, author INTEGER, time INTEGER, name TEXT, size INTEGER, text INTEGER, file TEXT UNIQUE, PRIMARY KEY(code,id));
 `);
  const query = (sql) => db.prepare(sql);
  const idleMs = 30 * 60 * 1000;
  if (
    !query("PRAGMA table_info(rooms)")
      .all()
      .some((c) => c.name === "lastActive")
  ) {
    db.exec("ALTER TABLE rooms ADD COLUMN lastActive INTEGER");
    query(
      "UPDATE rooms SET lastActive=COALESCE((SELECT MAX(seen) FROM members WHERE members.code=rooms.code),?)",
    ).run(Date.now());
  }
  db.exec("CREATE INDEX IF NOT EXISTS rooms_idle ON rooms(lastActive)");
  function activity(code) {
    query("UPDATE rooms SET lastActive=? WHERE code=?").run(Date.now(), code);
  }
  function expire() {
    for (const { code } of query(
      "SELECT code FROM rooms WHERE lastActive<=?",
    ).all(Date.now() - idleMs))
      end(code).catch(() => console.error("Expired room file cleanup failed"));
  }
  const filePath = (file) => {
    if (!/^[0-9a-f]{64}$/.test(file)) throw Error("Invalid file identifier");
    return path.join(dir, file + ".bin");
  };
  const exists = (code) => query("SELECT 1 FROM rooms WHERE code=?").get(code);
  const getMember = (code, key) =>
    query("SELECT id FROM members WHERE code=? AND key=?").get(code, hash(key));
  const fileFor = (code, id) =>
    query("SELECT file,name FROM items WHERE code=? AND id=?").get(code, id);
  function enter(code, create = false) {
    const key = token();
    db.exec("BEGIN IMMEDIATE");
    try {
      if (create) query("INSERT INTO rooms(code) VALUES (?)").run(code);
      const { serial: id } = query(
        "UPDATE rooms SET serial=serial+1 WHERE code=? RETURNING serial",
      ).get(code);
      query("INSERT INTO members VALUES (?,?,?,?)").run(
        hash(key),
        code,
        id,
        Date.now(),
      );
      activity(code);
      db.exec("COMMIT");
      return { code, token: key, id, host: id === 1 };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function status(code, after) {
    const members = query(
      "SELECT id FROM members WHERE code=? AND seen>? ORDER BY id",
    )
      .all(code, Date.now() - 20000)
      .map((m) => m.id);
    const rows = query(
      "SELECT * FROM items WHERE code=? AND id>? ORDER BY id LIMIT 51",
    ).all(code, after);
    const items = rows
      .slice(0, 50)
      .map(({ file, id, time, author, size, name, text }) => ({
        id,
        time,
        author,
        size,
        name,
        text: !!text,
        body:
          text && size <= 8192
            ? fs.readFileSync(filePath(file), "utf8")
            : undefined,
      }));
    const names = Object.fromEntries(
      query("SELECT id,displayName FROM room_names WHERE code=?")
        .all(code)
        .map((row) => [row.id, row.displayName]),
    );
    return { names, members, items, more: rows.length > 50 };
  }
  function add(code, { author, name, size, text, file }) {
    return query(
      "INSERT INTO items(code,id,author,time,name,size,text,file) SELECT ?,COALESCE(MAX(id),0)+1,?,?,?,?,?,? FROM items WHERE code=? RETURNING id",
    ).get(code, author, Date.now(), name, size, Number(text), file, code);
  }
  async function end(code) {
    const files = query("SELECT file FROM items WHERE code=?").all(code);
    query("DELETE FROM rooms WHERE code=?").run(code);
    for (const { file } of files)
      await fs.promises.rm(filePath(file), { force: true, maxRetries: 3 });
  }
  return {
    rename(code, id, value) {
      if (!value)
        return query("DELETE FROM room_names WHERE code=? AND id=?").run(
          code,
          id,
        );
      query(
        "INSERT INTO room_names VALUES (?,?,?) ON CONFLICT(code,id) DO UPDATE SET displayName=excluded.displayName",
      ).run(code, id, value);
    },
    activity,
    expire,
    exists,
    getMember,
    enter,
    status,
    add,
    end,
    filePath,
    fileFor,
    token,
    touch: (code, key) =>
      query("UPDATE members SET seen=? WHERE code=? AND key=?").run(
        Date.now(),
        code,
        hash(key),
      ),
    leave: (code, key) =>
      query("DELETE FROM members WHERE code=? AND key=?").run(code, hash(key)),
  };
};
