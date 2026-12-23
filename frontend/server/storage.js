import { get, put, del, list, BlobPreconditionFailedError } from "@vercel/blob";
import { randomBytes, createHash } from "node:crypto";
export const nonce = () => randomBytes(32).toString("hex");
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export function fail(status, message) {
  throw Object.assign(new Error(message), { safeStatus: status });
}
export const options = { access: "private", useCache: false };
export async function read(path) {
  // Preserve the original Blob ETag for conditional writes and deletes.
  const result = await get(path, {
    ...options,
    headers: { "Accept-Encoding": "identity" },
  });
  if (!result) return null;
  return {
    value: await new Response(result.stream).json(),
    etag: result.blob.etag,
  };
}
export async function write(path, value, etag) {
  try {
    await put(path, JSON.stringify(value), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: !!etag,
      ...(etag ? { ifMatch: etag } : {}),
    });
  } catch (e) {
    if (
      e instanceof BlobPreconditionFailedError ||
      /already exists|precondition/i.test(e.message)
    )
      fail(409, "Already in use or changed elsewhere. Please retry.");
    throw e;
  }
}
export async function change(path, fn, load = read) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const record = await load(path);
    if (!record) fail(404, "Not found");
    const reply = fn(record.value);
    try {
      await write(path, record.value, record.etag);
      return reply;
    } catch (e) {
      if (e.safeStatus !== 409 || attempt === 3) throw e;
      await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
    }
  }
}
export async function paths(prefix) {
  const names = [];
  let cursor;
  do {
    const batch = await list({ prefix, cursor });
    names.push(...batch.blobs.map((b) => b.pathname));
    cursor = batch.hasMore ? batch.cursor : null;
  } while (cursor);
  return names;
}
export { del, put, get, list };
