import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const required = [
  "index.html",
  "src/App.tsx",
  "src/components/PublicPages.tsx",
  "public/og-image.svg",
  "public/favicon.svg",
  "supabase/migrations/202612270001_geoquest_daily.sql",
  "supabase/functions/geoquest-api/index.ts",
  "supabase/functions/_shared/actions.ts",
  ".github/workflows/deploy-pages.yml",
  ".env.example",
  "README.md",
  "ATTRIBUTION.md",
];
let failed = false;
for (const file of required) {
  if (!existsSync(join(root, file))) {
    console.error(`Missing required file: ${file}`);
    failed = true;
  }
}

const secretPatterns = [
  // Value-shaped secrets only. Documentation legitimately *mentions*
  // "service-role" and shows YOUR_DB_PASSWORD placeholders to warn owners.
  /sbp_[A-Za-z0-9]{20,}/,
  /eyJ[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/,
  /postgres(?:ql)?:\/\/[^\s"']+:(?!YOUR_)[^\s"'@]+@/i,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  /(?:service[_-]?role|SUPABASE_SERVICE_ROLE_KEY)\s*[:=]\s*["']?[A-Za-z0-9._-]{20,}/i,
];
const skipDirs = new Set(["node_modules", "dist", ".git"]);
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(ts|tsx|js|mjs|json|md|sql|toml|yml|yaml|html|example)$/.test(name) || name === ".env.example") {
      const text = readFileSync(path, "utf8");
      for (const pattern of secretPatterns) {
        if (pattern.test(text)) {
          console.error(`Possible secret in ${path.replace(root, "")}: ${pattern}`);
          failed = true;
        }
      }
    }
  }
}
walk(root);

const envExample = readFileSync(join(root, ".env.example"), "utf8");
if (!envExample.includes("YOUR-GEOQUEST-PROJECT-REF")) {
  console.error(".env.example must stay a blank template");
  failed = true;
}
const sql = readFileSync(join(root, "supabase/migrations/202612270001_geoquest_daily.sql"), "utf8");
if (!sql.includes("enable row level security")) {
  console.error("Migration must enable RLS");
  failed = true;
}
if (failed) process.exit(1);
console.log("Package check passed: required files present, no secret-shaped values, RLS migration present.");
