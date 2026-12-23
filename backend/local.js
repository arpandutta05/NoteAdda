// Standalone development workspace. Never connect this process to the configured database.
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const mongoose = require("mongoose");
const path = require("node:path");
const fs = require("node:fs");
const dbPath = path.join(__dirname, ".local-db");
async function start() {
  fs.mkdirSync(dbPath, { recursive: true });
  const repl = await MongoMemoryReplSet.create({
    instanceOpts: [{ dbPath, port: 27028 }],
    replSet: {
      name: "folioLocal",
      count: 1,
      storageEngine: "wiredTiger",
      ip: "127.0.0.1",
    },
  });
  let server;
  async function stop() {
    server?.close();
    await mongoose.disconnect();
    await repl.stop({ doCleanup: false });
  }
  try {
    await require("./config/db")(repl.getUri("folio"));
    const secret = require("node:crypto").randomBytes(48).toString("hex");
    server = require("./app")(
      secret,
      "http://localhost:5173",
      false,
      path.join(__dirname, ".transfers", "local"),
    ).listen(5000, "localhost");
    server.requestTimeout = 0;
    await require("node:events").once(server, "listening");
    console.log(
      "Local development API ready on localhost:5000. Uses backend/.local-db only.",
    );
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  } catch (error) {
    await stop();
    throw error;
  }
}
start().catch(() => {
  console.error(
    "Local startup failed. Check ports 5000 and 27028 and the MongoDB binary download.",
  );
  process.exitCode = 1;
});
