const express = require("express"),
  User = require("./models/User"),
  jwt = require("jsonwebtoken");
const { rateLimit } = require("express-rate-limit");
module.exports = (
  secret,
  origin,
  secure = false,
  transferDir = require("node:fs").mkdtempSync(
    require("node:path").join(require("node:os").tmpdir(), "notefolio-test-"),
  ),
) => {
  const app = express();
  app.use(
    require("helmet")(),
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        (req.headers.origin && req.headers.origin !== origin) ||
        (!["GET", "OPTIONS", "HEAD"].includes(req.method) &&
          req.get("X-Notepad") !== "1")
      )
        return res.sendStatus(403);
      next();
    },
    require("cors")({ origin, credentials: true }),
    rateLimit({ windowMs: 60000, limit: 300 }),
    express.json({ limit: "1mb" }),
    require("cookie-parser")(),
  );
  app.get("/api/health", (req, res) =>
    res.json({ ready: User.db.readyState === 1 }),
  );
  const opts = { httpOnly: true, secure, sameSite: "strict", path: "/" };
  const cookie = secure ? "__Host-notepad" : "notepad";
  const session = (res, user, remember = false) => {
    const seconds = remember ? 2592000 : 28800;
    res.cookie(
      cookie,
      jwt.sign({ sub: user.id, v: user.version }, secret, {
        expiresIn: seconds,
      }),
      { ...opts, maxAge: seconds * 1000 },
    );
  };
  async function auth(req, res, next) {
    let token;
    try {
      token = jwt.verify(req.cookies[cookie], secret, {
        algorithms: ["HS256"],
      });
    } catch {
      return res.sendStatus(401);
    }
    req.user = await User.findOne({ _id: token.sub, version: token.v }).select(
      "+version",
    );
    if (!req.user) return res.sendStatus(401);
    next();
  }
  app.use(
    "/api",
    require("./routes/account")(auth, session, (res) =>
      res.clearCookie(cookie, opts),
    ),
  );
  app.use("/api/transfers", require("./routes/transfers")(transferDir));
  app.use("/api/public", require("./routes/public"));
  app.use("/api/notes", auth, require("./routes/notes"));
  app.use((req, res) => res.status(404).json({ error: "Not found" }));
  app.use((err, req, res, _next) => {
    const status =
      err.code === 11000
        ? 409
        : err.name === "ZodError" || err.status === 400
          ? 400
          : err.status === 413
            ? 413
            : 500;
    res.status(status).json({
      error:
        {
          409: "Already in use",
          400: "Invalid input. Check field lengths and format.",
          413: "Request too large",
        }[status] || "Request failed",
    });
  });
  return app;
};
