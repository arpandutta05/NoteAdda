const test = require("node:test"),
  assert = require("node:assert/strict"),
  m = require("mongoose"),
  request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
test("isolated workspace lifecycle", async (t) => {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    await m.disconnect();
    await db.stop();
  });
  await require("../config/db")(db.getUri());
  const secret = require("crypto").randomBytes(32).toString("hex");
  const app = require("../app")(secret, "http://localhost:5173");
  const agent = () => request.agent(app).set("X-Notepad", "1");
  const a = agent(),
    b = agent(),
    guest = agent(),
    credentials = { username: "Writer", password: "Testing Only 123" };
  await request(app).post("/api/auth/register").send(credentials).expect(403);
  await guest.get("/api/notes").expect(401);
  const registered = await a
    .post("/api/auth/register")
    .send(credentials)
    .expect(201);
  assert.equal(registered.body.username, "writer");
  assert.ok(!registered.body.passwordHash);
  const cookie = registered.headers["set-cookie"][0].split(";")[0];
  const expired = require("jsonwebtoken").sign(
    { sub: registered.body._id, v: 0 },
    secret,
    { expiresIn: -1 },
  );
  await guest
    .get("/api/notes")
    .set("Cookie", "notepad=" + expired)
    .expect(401);
  await b
    .post("/api/auth/register")
    .send({ ...credentials, username: "writer" })
    .expect(409);
  await b
    .post("/api/auth/register")
    .send({ ...credentials, username: "other" })
    .expect(201);
  await a.post("/api/notes").send({ userId: registered.body._id }).expect(400);
  const n = (
    await a
      .post("/api/notes")
      .send({ content: "<script>alert(1)</script><p>Text</p>" })
      .expect(201)
  ).body;
  assert.equal(n.visibility, "private");
  assert.equal(n.content, "<p>Text</p>");
  const url = "/api/notes/" + n._id,
    feed = "/api/public/notes";
  await b.get(url).expect(404);
  await b.patch(url).send({ title: "Forbidden" }).expect(404);
  await b.delete(url).expect(404);
  await b
    .patch(url + "/visibility")
    .send({ visibility: "public" })
    .expect(404);
  await a
    .patch(url)
    .send({ title: "Orchid", tags: ["plant"], isPinned: true })
    .expect(200);
  assert.equal(
    (await a.get("/api/notes?q=orch&tag=plant&view=Pinned")).body.items.length,
    1,
  );
  const share = async (visibility) =>
    feed +
    "/" +
    (
      await a
        .patch(url + "/visibility")
        .send({ visibility })
        .expect(200)
    ).body.shareId;
  const hidden = await share("unlisted");
  assert.equal((await guest.get(feed)).body.items.length, 0);
  await guest.get(hidden).expect(200);
  const link = await share("public");
  await guest.get(hidden).expect(404);
  const item = (await guest.get(feed)).body.items[0];
  assert.equal(item.author, "writer");
  assert.ok(!item.userId && !item._id);
  await share("private");
  await guest.get(link).expect(404);
  const archived = await share("public");
  await a.patch(url).send({ isArchived: true }).expect(200);
  await guest.get(archived).expect(404);
  await a.delete(url).expect(200);
  await b.delete(url + "/permanent").expect(404);
  await a.patch(url + "/restore").expect(200);
  await a.delete(url + "/permanent").expect(404);
  await a.delete(url).expect(200);
  await a.delete(url + "/permanent").expect(200);
  await a.post("/api/auth/logout").expect(204);
  await guest.get("/api/auth/me").set("Cookie", cookie).expect(401);
  await a
    .post("/api/auth/login")
    .send({ ...credentials, password: "invalid-password" })
    .expect(401);
  await a.post("/api/auth/login").send(credentials).expect(200);
  await a.patch("/api/users/preferences").send({ theme: "dark" }).expect(200);
  await a
    .patch("/api/auth/password")
    .send({ current: credentials.password, password: "updated-password" })
    .expect(204);
  await a
    .delete("/api/users/account")
    .send({ current: "updated-password", confirm: "writer" })
    .expect(204);
  await b.get("/api/auth/me").expect(200);
});
