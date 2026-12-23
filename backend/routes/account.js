const express = require("express"),
  bcrypt = require("bcryptjs"),
  User = require("../models/User"),
  Note = require("../models/Note");
const {
  z,
  username,
  password,
  profile,
  preferences,
  credentials,
} = require("../validators");
const { rateLimit } = require("express-rate-limit");
module.exports = (auth, session, clear) => {
  const r = express.Router();
  const limit = rateLimit({
    windowMs: 900000,
    limit: 15,
    skipSuccessfulRequests: true,
  });
  const me = (
    { user: { _id, username, email, displayName, avatar, preferences } },
    res,
  ) => res.json({ _id, username, email, displayName, avatar, preferences });
  r.get(
    "/auth/available",
    rateLimit({ windowMs: 60000, limit: 60 }),
    async (req, res) =>
      res.json({
        available: !(await User.exists({
          username: username.parse(req.query.username),
        })),
      }),
  );
  r.post(
    "/auth/register",
    rateLimit({ windowMs: 900000, limit: 10 }),
    async (req, res) => {
      const data = credentials
        .extend({ email: profile.shape.email })
        .parse(req.body);
      req.user = await User.create({
        username: data.username,
        email: data.email,
        passwordHash: await bcrypt.hash(data.password, 12),
      });
      session(res, req.user, data.remember);
      me(req, res.status(201));
    },
  );
  const dummy = bcrypt.hashSync("unused", 12);
  r.post("/auth/login", limit, async (req, res) => {
    const data = credentials.parse(req.body);
    const user = await User.findOne({ username: data.username }).select(
      "+passwordHash +version",
    );
    if (
      !(await bcrypt.compare(data.password, user?.passwordHash || dummy)) ||
      !user
    )
      return res.status(401).json({ error: "Invalid username or password" });
    req.user = user;
    session(res, user, data.remember);
    me(req, res);
  });
  r.get(["/auth/me", "/users/profile"], auth, me);
  r.post("/auth/logout", auth, async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { $inc: { version: 1 } });
    clear(res);
    res.sendStatus(204);
  });
  async function verify(req, res, next) {
    const user = await User.findOne({
      _id: req.user.id,
      version: req.user.version,
    }).select("+passwordHash");
    if (
      !user ||
      !(await bcrypt.compare(
        password.parse(req.body?.current),
        user.passwordHash,
      ))
    )
      return res.status(403).json({ error: "Check your current password" });
    next();
  }
  r.patch("/auth/password", limit, auth, verify, async (req, res) => {
    const passwordHash = await bcrypt.hash(
      password.parse(req.body.password),
      12,
    );
    const user = await User.findOneAndUpdate(
      { _id: req.user.id, version: req.user.version },
      { passwordHash, $inc: { version: 1 } },
      { returnDocument: "after" },
    ).select("+version");
    if (!user) return res.sendStatus(401);
    session(res, user);
    res.sendStatus(204);
  });
  for (const key of ["profile", "preferences"])
    r.patch("/users/" + key, auth, async (req, res) => {
      if (key === "profile") Object.assign(req.user, profile.parse(req.body));
      else Object.assign(req.user.preferences, preferences.parse(req.body));
      await req.user.save();
      me(req, res);
    });
  r.delete("/users/account", limit, auth, verify, async (req, res) => {
    z.literal(req.user.username).parse(req.body.confirm);
    await User.db.transaction(async (session) => {
      const result = await User.deleteOne(
        { _id: req.user.id, version: req.user.version },
        { session },
      );
      if (!result.deletedCount) throw Error();
      await Note.deleteMany({ userId: req.user.id }, { session });
    });
    clear(res);
    res.sendStatus(204);
  });
  return r;
};
