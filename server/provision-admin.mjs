import { initDatabase } from "./db.mjs";
import { ADMIN_ROLES, hashPassword, recordAuditLog } from "./auth.mjs";
import { loadServerEnv } from "./index.mjs";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith("--")) {
      args[key.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

loadServerEnv();
const args = parseArgs(process.argv.slice(2));
const email = (args.email || process.env.INITIAL_ADMIN_EMAIL || "").trim().toLowerCase();
const name = (args.name || process.env.INITIAL_ADMIN_NAME || "ASCENT Super Admin").trim();
const role = (args.role || "SUPER_ADMIN").trim().toUpperCase();
const password = args.password || process.env.INITIAL_ADMIN_PASSWORD || "";

if (!email || !password) {
  console.error(
    "Usage: node server/provision-admin.mjs --email admin@ascentecoresorts.in --name \"Admin Name\" --role SUPER_ADMIN --password \"<StrongPassword>\""
  );
  console.error("Or configure INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD in server/.env");
  process.exit(1);
}

if (!ADMIN_ROLES.includes(role)) {
  console.error(`Invalid role '${role}'. Allowed: ${ADMIN_ROLES.join(", ")}`);
  process.exit(1);
}

const db = initDatabase();
const passwordHash = hashPassword(password);
const nowIso = new Date().toISOString();

const existing = db.prepare("SELECT id, role FROM admin_users WHERE email = ?").get(email);
if (existing) {
  db.prepare(`
    UPDATE admin_users
    SET name = ?, role = ?, password_hash = ?, is_active = 1,
        failed_attempts = 0, locked_until = NULL, updated_at = ?
    WHERE id = ?
  `).run(name, role, passwordHash, nowIso, existing.id);

  recordAuditLog(db, {
    actorEmail: "CLI_PROVISIONER",
    actorRole: "SYSTEM",
    action: "PROVISION_ADMIN_UPDATED",
    resourceType: "admin_user",
    resourceId: existing.id,
    after: { email, name, role },
  });
  console.log(`[provision-admin] Updated ${role} account: ${email}`);
} else {
  const inserted = db
    .prepare(`
      INSERT INTO admin_users (email, name, role, password_hash, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `)
    .run(email, name, role, passwordHash, nowIso, nowIso);

  recordAuditLog(db, {
    actorEmail: "CLI_PROVISIONER",
    actorRole: "SYSTEM",
    action: "PROVISION_ADMIN_CREATED",
    resourceType: "admin_user",
    resourceId: inserted.lastInsertRowid,
    after: { email, name, role },
  });
  console.log(`[provision-admin] Created ${role} account: ${email}`);
}
