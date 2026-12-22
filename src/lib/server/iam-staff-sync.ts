import crypto from "node:crypto";
import type PocketBase from "pocketbase";
import { env } from "node:process";

const STAFF_API_URL = "https://api.science.kmitl.ac.th/iam/o/v2/staff?limit=0";
const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const TEACHER_USER_TYPE_ID = "000000000000002";
const STAFF_USER_TYPE_ID = "000000000000004";
const CS_DEPARTMENT_IDS = new Set(["lock-05-06", "35"]);

type StaffProfile = {
  role?: string | null;
  department?: {
    id?: string | number | null;
    registrar_faculty_id?: string | null;
    registrar_department_id?: string | null;
  } | null;
};

type StaffItem = {
  email?: string | null;
  status?: string | null;
  title?: string | null;
  special_title?: string | null;
  academic_position?: string | null;
  firstname_th?: string | null;
  lastname_th?: string | null;
  firstname_en?: string | null;
  lastname_en?: string | null;
  profiles?: StaffProfile[] | null;
};

let syncInFlight: Promise<void> | null = null;
let lastSyncSuccessAt = 0;

function cleanTitlePart(val: unknown): string {
  const v = String(val ?? "").trim();
  return !v || v === "-" ? "" : v;
}

function formatStaffName(item: StaffItem): string {
  const th = [item.firstname_th?.trim(), item.lastname_th?.trim()]
    .filter(Boolean)
    .join(" ");
  if (th) {
    const acad = cleanTitlePart(item.academic_position);
    const special = cleanTitlePart(item.special_title);
    let prefix = "";
    if (acad || special) {
      if (acad && special && acad !== special && !special.startsWith(acad)) {
        prefix = `${acad}${special}`;
      } else {
        prefix = special || acad;
      }
    } else {
      prefix = cleanTitlePart(item.title);
    }
    return `${prefix}${th}`.trim();
  }
  return [item.firstname_en?.trim(), item.lastname_en?.trim()]
    .filter(Boolean)
    .join(" ");
}

function extractStaffList(body: any): StaffItem[] {
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.data?.data)) return body.data.data;
  return [];
}

function isActiveCsMember(item: StaffItem): boolean {
  if (String(item.status ?? "").trim().toUpperCase() !== "Y") return false;
  const profiles = Array.isArray(item.profiles) ? item.profiles : [];
  return profiles.some((p) => {
    const dept = p?.department;
    if (!dept) return false;
    if (CS_DEPARTMENT_IDS.has(String(dept.id ?? "").trim())) return true;
    return (
      String(dept.registrar_faculty_id ?? "").trim() === "05" &&
      String(dept.registrar_department_id ?? "").trim() === "06"
    );
  });
}

function resolveCsUserTypeId(item: StaffItem): string {
  const profiles = Array.isArray(item.profiles) ? item.profiles : [];
  const isTeacher = profiles.some(
    (p) => String(p?.role ?? "").trim().toLowerCase() === "teacher",
  );
  return isTeacher ? TEACHER_USER_TYPE_ID : STAFF_USER_TYPE_ID;
}

export function isAdminOrSuperadmin(
  record: Record<string, any> | null | undefined,
  identity?: Record<string, any> | null,
): boolean {
  const candidates: unknown[] = [
    record?.role,
    record?.iam_role,
    identity?.role,
    identity?.profile?.role,
  ];
  if (Array.isArray(record?.roles)) {
    candidates.push(...record.roles);
  }
  const rawUserType = record?.user_type;
  if (Array.isArray(rawUserType)) {
    candidates.push(...rawUserType);
  } else if (typeof rawUserType === "string") {
    candidates.push(rawUserType);
  }
  const userTypes = record?.expand?.user_type;
  if (Array.isArray(userTypes)) {
    for (const ut of userTypes) {
      candidates.push(ut?.type, ut?.name, ut?.slug, ut?.code, ut?.id);
    }
  } else if (userTypes && typeof userTypes === "object") {
    candidates.push(
      userTypes.type,
      userTypes.name,
      userTypes.slug,
      userTypes.code,
      userTypes.id,
    );
  }
  return candidates.some((c) => {
    const v = String(c ?? "").trim().toLowerCase();
    return (
      v === "admin" ||
      v === "superadmin" ||
      v === "super_admin" ||
      v === "000000000000000" ||
      v === "000000000000009"
    );
  });
}

export async function syncMissingStaffNames(
  getAdminPb: () => Promise<PocketBase>,
): Promise<void> {
  const apiKey = env.IAM_STAFF_API_KEY?.trim();
  if (!apiKey) {
    console.warn("[iam-staff-sync] skipped: IAM_STAFF_API_KEY is not set");
    return;
  }
  if (syncInFlight) return syncInFlight;
  if (lastSyncSuccessAt && Date.now() - lastSyncSuccessAt < SYNC_COOLDOWN_MS) {
    return;
  }

  syncInFlight = (async () => {
    const res = await fetch(STAFF_API_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      throw new Error(`IAM staff API returned ${res.status}`);
    }
    const body = await res.json();
    const staffList = extractStaffList(body);
    if (staffList.length === 0) return;

    const pb = await getAdminPb();
    const existingUsers = await pb.collection("users").getFullList<{
      id: string;
      email?: string;
      name?: string;
    }>({
      fields: "id,email,name",
      batch: 500,
      requestKey: null,
    });

    const existingByEmail = new Map<
      string,
      { id: string; email?: string; name?: string }
    >();
    for (const user of existingUsers) {
      const email = user.email?.trim().toLowerCase();
      if (email) existingByEmail.set(email, user);
    }

    let updatedCount = 0;
    let createdCount = 0;

    for (const item of staffList) {
      const email = item.email?.trim().toLowerCase();
      if (!email || !email.includes("@")) continue;
      const fullName = formatStaffName(item);
      if (!fullName) continue;

      const existing = existingByEmail.get(email);
      if (existing) {
        if (!String(existing.name ?? "").trim()) {
          try {
            await pb.collection("users").update(existing.id, { name: fullName });
            existing.name = fullName;
            updatedCount += 1;
          } catch (err: any) {
            console.warn(
              `[iam-staff-sync] failed to update name for ${email}:`,
              err?.message || err,
            );
          }
        }
        continue;
      }

      if (!isActiveCsMember(item)) continue;

      try {
        const randomPassword = crypto.randomBytes(24).toString("hex");
        const created = await pb.collection("users").create({
          email,
          emailVisibility: true,
          verified: true,
          name: fullName,
          password: randomPassword,
          passwordConfirm: randomPassword,
          user_type: [resolveCsUserTypeId(item)],
        });
        existingByEmail.set(email, {
          id: created?.id || email,
          email,
          name: fullName,
        });
        createdCount += 1;
      } catch (err: any) {
        console.warn(
          `[iam-staff-sync] failed to create user for ${email}:`,
          err?.message || err,
        );
      }
    }

    lastSyncSuccessAt = Date.now();
    if (updatedCount > 0 || createdCount > 0) {
      console.info(
        `[iam-staff-sync] synced IAM directory: created ${createdCount}, updated ${updatedCount}`,
      );
    }
  })()
    .catch((err) => {
      console.error("[iam-staff-sync] failed:", err);
    })
    .finally(() => {
      syncInFlight = null;
    });

  return syncInFlight;
}
