const test = require("node:test"),
  assert = require("node:assert/strict"),
  request = require("supertest");
test("five-character rooms support two-way group sharing and isolate members", async () => {
  const app = require("../app")("unused", "http://localhost:5173");
  function post(path, room) {
    const r = request(app)
      .post("/api/transfers/" + path)
      .set("X-Notepad", "1");
    return room ? r.set("X-Code", room.code).set("X-Transfer", room.token) : r;
  }
  const host = (await post("create").expect(200)).body;
  assert.match(host.code, /^[A-Z0-9]{5}$/);
  const join = () => post("join").send({ code: host.code.toLowerCase() });
  const guest = (await join()).body;
  const other = (await post("create")).body;
  const foreign = { ...other, code: host.code };
  await post("name", host).send({ name: "Arpan" }).expect(200);
  await post("name", guest).send({ name: "  Maya  " }).expect(200);
  await post("name", guest).send({ name: "Changed", id: host.id }).expect(400);
  await post("name", foreign).send({ name: "Invalid" }).expect(404);
  assert.deepEqual((await post("status", guest)).body.names, {
    1: "Arpan",
    2: "Maya",
  });
  await post("name", guest).send({ name: "" }).expect(200);
  assert.deepEqual((await post("status", host)).body.names, { 1: "Arpan" });
  const bytes = Buffer.from([0, 1, 255]);
  const upload = (member, body) =>
    post("upload", member)
      .type("application/octet-stream")
      .set("X-Name", "test.bin")
      .send(body);
  await upload(host, bytes).expect(201);
  await upload(guest, bytes).expect(201);
  await post("upload", guest)
    .type("application/octet-stream")
    .set("X-Name", "message.txt")
    .set("X-Text", "1")
    .send(Buffer.from("hello"))
    .expect(201);
  const third = (await join()).body;
  const status = (await post("status", third)).body;
  assert.equal(status.members.length, 3);
  assert.equal(status.items[2].body, "hello");
  assert.equal(
    (await post("status", host).send({ after: 2 })).body.items.length,
    1,
  );
  for (const member of [host, third, guest])
    assert.deepEqual(
      (await post("receive", member).send({ id: 2 }).expect(200)).body,
      bytes,
    );
  await post("receive", other).send({ id: 1 }).expect(404);
  await post("status", foreign).expect(404);
  await upload(foreign, bytes).expect(404);
  await post("cancel", guest).expect(403);
  await post("leave", guest).expect(204);
  await post("status", guest).expect(404);
  await post("status", third).expect(200);
  await post("cancel", host).expect(204);
  await post("status", third).expect(404);
  for (let i = 0; i < 8; i++) await join().expect(404);
  await join().expect(429);
});

test("room history survives restart and former size, time and item caps", async () => {
  const fs = require("node:fs"),
    path = require("node:path");
  const directory = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "notefolio-large-"),
  );
  const server = () =>
    require("../app")(
      "unused",
      "http://localhost:5173",
      false,
      require("node:path").join(directory, ".transfers"),
    );
  let app = server();
  const host = (
    await request(app)
      .post("/api/transfers/create")
      .set("X-Notepad", "1")
      .expect(200)
  ).body;
  assert.equal(host.expires, undefined);
  const post = (route) =>
    request(app)
      .post("/api/transfers/" + route)
      .set("X-Notepad", "1")
      .set("X-Code", host.code)
      .set("X-Transfer", host.token);
  const bytes = Buffer.alloc(21 * 1024 * 1024, 65);
  const upload = (data) =>
    post("upload")
      .type("application/octet-stream")
      .set("X-Name", "group.bin")
      .send(data)
      .expect(201);
  await upload(bytes);
  for (let i = 0; i < 100; i++) await upload(Buffer.from("sample"));
  app = server();
  assert.equal(
    (await post("status").send({ after: 100 }).expect(200)).body.items[0].id,
    101,
  );
  const { ticket } = (await post("download").send({ id: 1 }).expect(200)).body;
  const url = "/api/transfers/download/" + ticket;
  const result = await request(app).get(url).responseType("blob").expect(200);
  assert.equal(result.body.length, bytes.length);
  assert.ok(result.body.equals(bytes));
  await request(app).get(url).expect(404);
  await post("cancel").expect(204);
  assert.equal(
    fs
      .readdirSync(require("node:path").join(directory, ".transfers"))
      .filter((f) => f.endsWith(".bin")).length,
    0,
  );
});

test("room inactivity is shared and status polling cannot renew it", async (t) => {
  const fs = require("node:fs"),
    path = require("node:path");
  const dir = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "idle-room-"),
  );
  const app = require("../app")("unused", "http://localhost:5173", false, dir);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  function post(route, room) {
    const req = request(app)
      .post("/api/transfers/" + route)
      .set("X-Notepad", "1");
    return room
      ? req.set("X-Code", room.code).set("X-Transfer", room.token)
      : req;
  }
  const host = (await post("create").expect(200)).body;
  const join = () => post("join").send({ code: host.code });
  const guest = (await join().expect(200)).body;
  now += 29 * 60000;
  await post("upload", guest)
    .type("application/octet-stream")
    .set("X-Name", "file.txt")
    .send(Buffer.from("hello"))
    .expect(201);
  const { ticket } = (await post("download", guest).send({ id: 1 }).expect(200))
    .body;
  now += 30 * 60000 - 1;
  await post("status", host).expect(200);
  now++;
  await post("status", guest).expect(404);
  await join().expect(404);
  await request(app)
    .get("/api/transfers/download/" + ticket)
    .expect(404);
  assert.equal(
    fs.readdirSync(dir).some((name) => name.endsWith(".bin")),
    false,
  );
});
