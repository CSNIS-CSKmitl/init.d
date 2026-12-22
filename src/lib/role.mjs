const NON_STANDALONE_ROLES = new Set([
  "admin",
  "head",
  "csnis_member",
  "reporter",
  "head_csnis",
]);

/** @param {string} id @param {Set<string>} roles */
function addIdRole(id, roles) {
  if (id === "000000000000000") roles.add("admin");
  if (id === "000000000000001") {
    roles.add("students");
    roles.add("student");
  }
  if (id === "000000000000002") {
    roles.add("teachers");
    roles.add("teacher");
  }
  if (id === "000000000000003") {
    roles.add("guests");
    roles.add("guest");
  }
  if (id === "000000000000004") roles.add("staff");
  if (id === "000000000000005") roles.add("head");
  if (id === "000000000000009") {
    roles.add("superadmin");
    roles.add("super_admin");
  }
  if (id === "000000000000010") roles.add("reporter");
  if (id === "000000000000011") roles.add("csnis_member");
  if (id === "000000000000012") roles.add("head_csnis");
}

/** @param {any} typeOrUser */
function extractRoles(typeOrUser) {
  const roles = new Set();
  if (!typeOrUser) return roles;
  const u = typeOrUser;
  const isRawId = (/** @type {string} */ s) => /^0{10,}\d+$/.test(s.trim());
  if (typeof u === "string") {
    const v = u.trim().toLowerCase();
    if (!isRawId(v)) roles.add(v);
    addIdRole(v, roles);
  } else if (Array.isArray(u)) {
    for (const item of u) {
      if (typeof item === "string") {
        const v = item.trim().toLowerCase();
        if (!isRawId(v)) roles.add(v);
        addIdRole(v, roles);
      } else if (item && typeof item === "object") {
        if (item.type && !isRawId(String(item.type)))
          roles.add(String(item.type).trim().toLowerCase());
        if (item.id) addIdRole(String(item.id), roles);
      }
    }
  } else if (typeof u === "object") {
    if (Array.isArray(u.roles)) {
      for (const r of u.roles) {
        if (typeof r === "string" && !isRawId(r))
          roles.add(r.trim().toLowerCase());
      }
    }
    if (u.type && !isRawId(String(u.type)))
      roles.add(String(u.type).trim().toLowerCase());
    if (Array.isArray(u.expand?.user_type)) {
      for (const item of u.expand.user_type) {
        if (item?.type && !isRawId(String(item.type)))
          roles.add(String(item.type).trim().toLowerCase());
        if (item?.id) addIdRole(String(item.id), roles);
      }
    } else if (u.expand?.user_type && typeof u.expand.user_type === "object") {
      if (u.expand.user_type.type && !isRawId(String(u.expand.user_type.type)))
        roles.add(String(u.expand.user_type.type).trim().toLowerCase());
      if (u.expand.user_type.id) addIdRole(String(u.expand.user_type.id), roles);
    }
    const ut = u.user_type;
    if (Array.isArray(ut)) {
      for (const item of ut) {
        if (typeof item === "string") {
          if (!isRawId(item)) roles.add(item.trim().toLowerCase());
          addIdRole(item, roles);
        }
      }
    } else if (typeof ut === "string") {
      if (!isRawId(ut)) roles.add(ut.trim().toLowerCase());
      addIdRole(ut, roles);
    }
  }
  return roles;
}

/** @param {any} user */
export function hasInvalidRoleConfiguration(user) {
  if (!user) return false;
  const roles = Array.from(extractRoles(user));
  if (roles.length === 0) return false;
  return roles.every((r) => NON_STANDALONE_ROLES.has(r));
}

/** @param {any} typeOrUser */
export function isAppAdmin(typeOrUser) {
  if (!typeOrUser) return false;
  if (hasInvalidRoleConfiguration(typeOrUser)) return false;
  const roles = extractRoles(typeOrUser);
  return ["admin", "super_admin", "superadmin", "head"].some((r) =>
    roles.has(r),
  );
}
