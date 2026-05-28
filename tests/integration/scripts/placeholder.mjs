import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const task = process.argv[2] || "task";

if (task === "clean") {
  for (const path of ["coverage", "dist", "test-results"]) {
    rmSync(path, { force: true, recursive: true });
  }
}

if (task === "build") {
  mkdirSync("dist", { recursive: true });
  writeFileSync("dist/.placeholder", "placeholder\n");
}

if (task === "test" || task === "integration:test") {
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/.placeholder", "placeholder\n");
}

console.log(`[integration-tests] ${task}: placeholder`);
