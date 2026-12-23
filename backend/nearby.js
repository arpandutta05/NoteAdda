// Opt-in, transfer-only listener. No account or database routes.
const express = require("express"),
  path = require("node:path"),
  os = require("node:os");
const addresses = Object.values(os.networkInterfaces())
  .flat()
  .filter(
    (x) =>
      x.family === "IPv4" &&
      !x.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address),
  )
  .map((x) => x.address);
const ip = process.argv[2] || addresses[0];
if (ip !== "127.0.0.1" && !addresses.includes(ip))
  throw Error("Choose a private IPv4 address on this computer");
const host = ip + ":5180";
const app = express(),
  dist = path.resolve(__dirname, "../frontend/dist");
app.use(
  require("helmet")({
    contentSecurityPolicy: {
      directives: { "upgrade-insecure-requests": null },
    },
    strictTransportSecurity: false,
  }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.get("host") !== host ||
      (req.method === "POST" &&
        (req.get("origin") !== "http://" + host ||
          req.get("X-Notepad") !== "1"))
    )
      return res.sendStatus(403);
    next();
  },
);
app.get("/", (req, res) => res.redirect("/nearby"));
app.get("/nearby", (req, res) => res.sendFile(path.join(dist, "index.html")));
app.use("/assets", express.static(path.join(dist, "assets")));
app.use(
  "/api/transfers",
  require("express-rate-limit").rateLimit({ windowMs: 60000, limit: 300 }),
  express.json({ limit: "4kb" }),
  require("./routes/transfers")(path.join(__dirname, ".transfers", "nearby")),
);
app.use((err, req, res, _next) =>
  res
    .status(err.status === 413 ? 413 : 400)
    .json({ error: "Invalid transfer request" }),
);
app.listen(5180, ip, () =>
  console.log(
    "Trusted Wi-Fi only. Open on both devices: http://" +
      host +
      "/nearby  |  Ctrl+C to stop.",
  ),
).requestTimeout = 0;
