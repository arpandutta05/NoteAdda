require("dotenv").config({ quiet: true });
const {
  MONGO_URI,
  JWT_SECRET,
  CLIENT_URL = "http://localhost:5173",
  PORT = 5000,
  NODE_ENV = "development",
} = process.env;
async function start() {
  if (
    !MONGO_URI ||
    !JWT_SECRET ||
    JWT_SECRET.length < 32 ||
    new URL(CLIENT_URL).origin !== CLIENT_URL ||
    !["development", "production"].includes(NODE_ENV) ||
    (NODE_ENV === "production" && !CLIENT_URL.startsWith("https://")) ||
    !Number.isInteger(+PORT) ||
    +PORT < 1 ||
    +PORT > 65535
  )
    throw Error();
  await require("./config/db")(MONGO_URI);
  require("./app")(
    JWT_SECRET,
    CLIENT_URL,
    NODE_ENV === "production",
    process.env.TRANSFER_DIR ||
      require("node:path").join(__dirname, ".transfers", "server"),
  ).listen(+PORT, () => console.log("Listening on port", PORT)).requestTimeout =
    0;
}
start().catch(() => {
  console.error(
    "Startup failed. Check environment, MongoDB connectivity and indexes.",
  );
  process.exit(1);
});
