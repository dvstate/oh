#!/usr/bin/env node

import { execSync } from "child_process";
import { existsSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join, resolve } from "path";

function hasGitMetadata(startDir) {
  let currentDir = resolve(startDir);

  while (true) {
    if (existsSync(join(currentDir, ".git"))) {
      return true;
    }

    const parentDir = dirname(currentDir);
    if (parentDir === currentDir) {
      return false;
    }
    currentDir = parentDir;
  }
}

function normalizeGitDescribe(version) {
  if (!version.includes("-") && !version.includes(".") && version.match(/^[0-9a-f]+(-dirty)?$/)) {
    if (version.endsWith("-dirty")) {
      const hash = version.replace("-dirty", "");
      return `0.0.0-g${hash}-dirty`;
    }

    return `0.0.0-g${version}`;
  }

  return version;
}

function applyFallbackBuildInfo(buildInfo) {
  const commit = process.env.CI_COMMIT_SHA || process.env.GIT_COMMIT || "";
  const branch = process.env.CI_COMMIT_REF_NAME || process.env.GIT_BRANCH || "";
  const tag = process.env.CI_COMMIT_TAG || "";

  buildInfo.gitCommit = commit || "unknown";
  buildInfo.gitCommitShort = commit ? commit.substring(0, 7) : "unknown";
  buildInfo.gitBranch = branch || "unknown";
  buildInfo.version = tag || (commit ? `0.0.0-g${buildInfo.gitCommitShort}` : "0.0.0-nogit");
}

function getBuildInfo() {
  const buildInfo = {
    buildDate: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    nodeVersion: process.version,
  };

  if (!hasGitMetadata(process.cwd())) {
    applyFallbackBuildInfo(buildInfo);
    return buildInfo;
  }

  try {
    // Get git commit hash
    buildInfo.gitCommit = execSync("git rev-parse HEAD", {
      encoding: "utf8",
    }).trim();
    buildInfo.gitCommitShort = buildInfo.gitCommit.substring(0, 7);
  } catch (error) {
    console.warn("Warning: Could not get git commit hash:", error.message);
    buildInfo.gitCommit = "unknown";
    buildInfo.gitCommitShort = "unknown";
  }

  try {
    // Use git describe to get version in the exact format required
    // Format examples:
    //   1.2.3                 - Clean release on tag
    //   1.2.3-5-g7a8b9c0      - 5 commits after tag 1.2.3
    //   1.2.3-5-g7a8b9c0-dirty - With uncommitted changes
    //   7a8b9c0               - No tags found (just commit hash)
    const version = execSync("git describe --tags --always --dirty", {
      encoding: "utf8",
    }).trim();

    buildInfo.version = normalizeGitDescribe(version);
  } catch (error) {
    console.warn("Warning: Could not get git version:", error.message);
    buildInfo.version = "0.0.0-nogit";
  }

  try {
    // Get git branch
    buildInfo.gitBranch = execSync("git rev-parse --abbrev-ref HEAD", {
      encoding: "utf8",
    }).trim();
  } catch (error) {
    console.warn("Warning: Could not get git branch:", error.message);
    buildInfo.gitBranch = "unknown";
  }

  return buildInfo;
}

function main() {
  console.info("Generating build information...");

  const buildInfo = getBuildInfo();

  // Ensure the directory exists
  const outputDir = "src/generated";
  mkdirSync(outputDir, { recursive: true });

  // Write build info as JSON
  const outputPath = `${outputDir}/build-info.json`;
  writeFileSync(outputPath, JSON.stringify(buildInfo, null, 2));

  // Write build info as TypeScript module
  const tsContent = `// This file is auto-generated. Do not edit manually.
// Generated at: ${buildInfo.buildDate}

export interface BuildInfo {
  version: string;
  gitCommit: string;
  gitCommitShort: string;
  gitBranch: string;
  buildDate: string;
  environment: string;
  nodeVersion: string;
}

export const buildInfo: BuildInfo = ${JSON.stringify(buildInfo, null, 2)};

export default buildInfo;
`;

  const tsOutputPath = `${outputDir}/build-info.ts`;
  writeFileSync(tsOutputPath, tsContent);

  console.info("Build information generated:");
  console.info(`  Version: ${buildInfo.version}`);
  console.info(`  Git Commit: ${buildInfo.gitCommitShort}`);
  console.info(`  Environment: ${buildInfo.environment}`);
  console.info(`  Build Date: ${buildInfo.buildDate}`);
  console.info(`  Output: ${tsOutputPath}`);
}

main();
