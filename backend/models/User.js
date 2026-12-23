const m = require("mongoose");
module.exports = m.model(
  "User",
  new m.Schema(
    {
      username: { type: String, required: true, unique: true, lowercase: true },
      passwordHash: { type: String, required: true, select: false },
      version: { type: Number, default: 0, select: false },
      email: String,
      displayName: String,
      avatar: String,
      preferences: {
        theme: { type: String, default: "system" },
        size: { type: Number, default: 18 },
        color: { type: String, default: "cream" },
        discover: { type: Boolean, default: true },
      },
    },
    { timestamps: true },
  ),
);
