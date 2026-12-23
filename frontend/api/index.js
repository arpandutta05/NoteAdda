import express from "express";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import accounts from "../server/accounts.js";
import rooms from "../server/rooms.js";
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(
  (req, res, next) => {
    res.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (
      !["GET", "HEAD"].includes(req.method) &&
      (req.get("X-Notepad") !== "1" ||
        req.get("origin") !== "https://" + req.get("host"))
    )
      return res.sendStatus(403);
    if (!process.env.BLOB_READ_WRITE_TOKEN || !process.env.JWT_SECRET)
      return res.status(503).json({ error: "Storage not configured" });
    next();
  },
  rateLimit({ windowMs: 60000, limit: 300 }),
  express.json({ limit: "1mb" }),
  cookieParser(),
);
app.get("/api/health", (req, res) => res.json({ ready: true }));
app.use(
  [
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/password",
    "/api/users/account",
    "/api/transfers/join",
    "/api/transfers/create",
  ],
  rateLimit({ windowMs: 60000, limit: 12 }),
);
app.use("/api/transfers", rooms);
app.use("/api", accounts);
app.use((req, res) => res.status(404).json({ error: "Not found" }));
app.use((err, req, res, _next) => {
  if (res.headersSent) {
    res.end();
    return;
  }
  const status =
    err.safeStatus ||
    (err.name === "ZodError" || err.status === 400
      ? 400
      : err.status === 413
        ? 413
        : 500);
  if (status === 500)
    console.error("Request error", err.name, err.constructor.name);
  res
    .status(status)
    .json({
      error: err.safeStatus
        ? err.message
        : status === 400
          ? "Invalid input"
          : status === 413
            ? "Request too large"
            : "Request failed",
    });
});
export default app;
