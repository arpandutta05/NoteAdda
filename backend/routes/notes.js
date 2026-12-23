const r = require("express").Router(),
  Note = require("../models/Note"),
  { fields, list } = require("../services/notes"),
  { z } = require("../validators");
const owner = (req) => ({ userId: req.user._id });
const target = (req) => ({ ...owner(req), _id: req.params.id });
r.param("id", (req, res, next) =>
  /^[a-f0-9]{24}$/.test(req.params.id) ? next() : res.sendStatus(404),
);
r.get("/", (req, res) => list(req, res, owner(req)));
r.get("/filters", async (req, res) => {
  const filter = owner(req);
  res.json({
    tags: await Note.distinct("tags", filter),
    categories: await Note.distinct("category", filter),
  });
});
r.post("/", async (req, res) =>
  res
    .status(201)
    .json(await Note.create({ ...fields(req.body), ...owner(req) })),
);
function send(res, n) {
  return n ? res.json(n) : res.sendStatus(404);
}
r.get("/:id", async (req, res) => send(res, await Note.findOne(target(req))));
function update(fn, filter = {}) {
  return async (req, res) =>
    send(
      res,
      await Note.findOneAndUpdate({ ...target(req), ...filter }, fn(req), {
        returnDocument: "after",
      }),
    );
}
const revoke = {
  visibility: "private",
  publishedAt: null,
  $unset: { shareId: 1 },
};
r.patch(
  "/:id",
  update(
    (req) => {
      const data = fields(req.body);
      return data.isArchived ? { ...data, ...revoke } : data;
    },
    { isDeleted: false },
  ),
);
r.delete(
  "/:id",
  update(() => ({ ...revoke, isDeleted: true, deletedAt: new Date() }), {
    isDeleted: false,
  }),
);
r.patch(
  "/:id/restore",
  update(() => ({ isDeleted: false, deletedAt: null }), { isDeleted: true }),
);
r.delete("/:id/permanent", async (req, res) =>
  send(res, await Note.findOneAndDelete({ ...target(req), isDeleted: true })),
);
r.patch(
  "/:id/visibility",
  update(
    (req) => {
      const visibility = z
        .enum(["private", "public", "unlisted"])
        .parse(req.body?.visibility);
      return visibility === "private"
        ? revoke
        : {
            visibility,
            publishedAt: new Date(),
            shareId: require("crypto").randomBytes(32).toString("hex"),
          };
    },
    { isArchived: false, isDeleted: false },
  ),
);
module.exports = r;
