import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");

function hasUtf8Bom(filePath) {
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(3);
    const bytesRead = fs.readSync(fd, buf, 0, 3, 0);
    return bytesRead >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  } finally {
    fs.closeSync(fd);
  }
}

function collectFiles(dirPath, results) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, results);
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
}

console.log("=== 1. UTF-8 (No BOM) check ===");
const rootEntries = fs.readdirSync(repoRoot, { withFileTypes: true });
const rootTextFiles = rootEntries
  .filter(
    (entry) =>
      entry.isFile() &&
      (entry.name.endsWith(".user.js") ||
        entry.name.endsWith(".user.css") ||
        entry.name === "README.md")
  )
  .map((entry) => path.join(repoRoot, entry.name))
  .sort();

const agentFiles = [];
collectFiles(path.join(repoRoot, ".agents"), agentFiles);

const filesToCheck = [...rootTextFiles, ...agentFiles];
const bomErrors = filesToCheck.filter(hasUtf8Bom);
if (bomErrors.length > 0) {
  console.error("UTF-8 BOM detected in:\n" + bomErrors.map((f) => `  - ${path.relative(repoRoot, f)}`).join("\n"));
  process.exit(1);
}
console.log(`UTF-8 (No BOM) OK (${filesToCheck.length} files checked).`);

console.log("=== 2. JavaScript syntax check (node --check) ===");
const userJsFiles = rootTextFiles.filter((f) => f.endsWith(".user.js"));
for (const file of userJsFiles) {
  console.log(`  -> ${path.basename(file)}`);
  const result = spawnSync(process.execPath, ["--check", file], {
    cwd: repoRoot,
    stdio: "inherit",
    shell: false,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    console.error(`Syntax check failed for ${path.basename(file)}`);
    process.exit(result.status ?? 1);
  }
}

console.log("\nAll cloud verification gates passed!");
