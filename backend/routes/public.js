const r = require("express").Router(),
  Note = require("../models/Note"),
  User = require("../models/User"),
  { username } = require("../validators");
const { visible, list, projection, publish } = require("../services/notes");
r.get("/notes", (req, res) => list(req, res, { ...visible }, true));
r.get("/users/:username", async (req, res) => {
  const user = await User.findOne({
    username: username.parse(req.params.username),
  }).select("_id");
  if (!user) return res.sendStatus(404);
  return list(req, res, { ...visible, userId: user.id }, true);
});
r.get("/notes/:shareId", async (req, res) => {
  const n = await Note.findOne({
    ...visible,
    visibility: { $in: ["public", "unlisted"] },
    shareId: req.params.shareId,
  })
    .select(projection)
    .populate("userId", "username -_id")
    .lean();
  if (!n?.userId) return res.sendStatus(404);
  res.json(publish(n));
});
module.exports = r;
