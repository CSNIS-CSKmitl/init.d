import PocketBase from "pocketbase";

const PB_URL = process.env.POCKETBASE_URL || "http://127.0.0.1:8090";
const IDENTITY = process.env.DEBUG_IDENTITY;
const PASSWORD = process.env.DEBUG_PASSWORD;

if (!IDENTITY || !PASSWORD) {
  console.error("Set DEBUG_IDENTITY and DEBUG_PASSWORD env vars.");
  process.exit(1);
}

const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);
const auth = await pb
  .collection("users")
  .authWithPassword(IDENTITY, PASSWORD);
console.log("logged in as:", auth.record.username);

// Now mimic hooks.server.ts
await pb.collection("users").authRefresh();
const userId = pb.authStore.record?.id;
console.log("user id:", userId);
const full = await pb
  .collection("users")
  .getOne(userId, { expand: "user_type" });
console.log("full.user_type (raw):", JSON.stringify(full.user_type, null, 2));
console.log("full.expand:", JSON.stringify(full.expand, null, 2));

const t = full.user_type;
const typeName = typeof t === "object" && t ? t.type : null;
console.log("resolved typeName:", typeName);
console.log(
  "role would be:",
  typeName?.toLowerCase() === "admin" ? "admin" : "user",
);
