const { z } = require("zod");
const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/);
const password = z
  .string()
  .min(10)
  .max(72)
  .refine((s) => Buffer.byteLength(s) <= 72 && !s.includes("\0"));
const credentials = z.strictObject({
  username,
  password,
  remember: z.boolean().optional(),
});
const profile = z.strictObject({
  email: z.union([z.email().max(254), z.literal("")]).optional(),
  displayName: z.string().trim().max(60).optional(),
  avatar: z
    .string()
    .max(150000)
    .regex(/^(?:data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+)?$/)
    .optional(),
});
const color = z.enum(["cream", "mint", "lilac", "sky", "peach", "rose"]);
const preferences = z
  .strictObject({
    theme: z.enum(["light", "dark", "system"]),
    size: z.int().min(14).max(26),
    color,
    discover: z.boolean(),
  })
  .partial();
const note = z
  .strictObject({
    title: z.string().max(200),
    content: z.string().max(200000),
    tags: z.array(z.string().trim().min(1).max(32)).max(20),
    category: z.string().trim().max(50),
    color,
    isPinned: z.boolean(),
    isFavorite: z.boolean(),
    isArchived: z.boolean(),
  })
  .partial();
module.exports = {
  z,
  username,
  password,
  credentials,
  profile,
  preferences,
  note,
};
