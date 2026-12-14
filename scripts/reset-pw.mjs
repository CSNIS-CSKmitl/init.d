import PocketBase from "pocketbase";

const PB_URL = process.env.POCKETBASE_URL || "http://127.0.0.1:8090";
const PB_ADMIN_EMAIL = process.env.PB_ADMIN_EMAIL;
const PB_ADMIN_PASSWORD = process.env.PB_ADMIN_PASSWORD;
const TARGET_USER = process.env.TARGET_USERNAME || "";
const NEW_PASSWORD = process.env.NEW_PASSWORD || "";

if (!PB_ADMIN_EMAIL || !PB_ADMIN_PASSWORD || !TARGET_USER || !NEW_PASSWORD) {
  console.error("Set PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD, TARGET_USERNAME, NEW_PASSWORD env vars.");
  process.exit(1);
}

const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);
await pb.admins.authWithPassword(PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD);
const user = await pb
  .collection("users")
  .getFirstListItem(`username = "${TARGET_USER.replace(/"/g, '\\"')}"`);
console.log("Found:", user.username, "/", user.email);
await pb
  .collection("users")
  .update(user.id, { password: NEW_PASSWORD, passwordConfirm: NEW_PASSWORD });
console.log("[ok] password reset");
const test = await pb
  .collection("users")
  .authWithPassword(TARGET_USER, NEW_PASSWORD);
console.log("[ok] login test succeeded, user id =", test.record.id);
