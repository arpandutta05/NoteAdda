const m = require("mongoose");
const schema = new m.Schema(
  {
    userId: { type: m.Schema.Types.ObjectId, required: true, ref: "User" },
    title: { type: String, default: "" },
    content: { type: String, default: "" },
    plainText: { type: String, default: "" },
    color: { type: String, default: "cream" },
    category: { type: String, default: "" },
    tags: [String],
    visibility: {
      type: String,
      enum: ["private", "public", "unlisted"],
      default: "private",
    },
    shareId: { type: String, unique: true, sparse: true },
    publishedAt: Date,
    deletedAt: Date,
    isPinned: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    isFavorite: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true },
);
schema.index({ userId: 1, isDeleted: 1, isArchived: 1, updatedAt: -1 });
schema.index({ visibility: 1, isDeleted: 1, isArchived: 1, publishedAt: -1 });
module.exports = m.model("Note", schema);
