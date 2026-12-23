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
  const result = await get(path, options);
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
export async function change(path, fn) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const record = await read(path);
    if (!record) fail(404, "Not found");
    const reply = fn(record.value);
    try {
      await write(path, record.value, record.etag);
      return reply;
    } catch (e) {
      if (e.safeStatus !== 409 || attempt === 3) throw e;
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
export { del, put, get };
