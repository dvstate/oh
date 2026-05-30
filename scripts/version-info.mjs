#!/usr/bin/env node

// Purpose: report and validate release versions for Odyssey Health packages and
// Docker image tags.
// Used by: root version:* scripts and release-readiness checks.
// Notes: --check validates package identity, semver formatting, and aligned
// fixed-version Manager packages; --json emits machine-readable metadata.

import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();

const packages = [
  { name: "root", path: "package.json", release: false },
  { name: "@odyssey/manager", path: "apps/manager/package.json", release: true, group: "manager" },
  { name: "@odyssey/manager-backend", path: "apps/manager/services/backend/package.json", release: true, group: "manager" },
  { name: "@odyssey/manager-frontend", path: "apps/manager/services/frontend/package.json", release: true, group: "manager" },
  { name: "@odyssey/shared", path: "apps/manager/shared/package.json", release: true, group: "manager" },
  { name: "@odyssey/server", path: "apps/server/package.json", release: true, group: "server" },
  { name: "@odyssey/contracts", path: "packages/contracts/package.json", release: true, group: "contracts" },
  { name: "@odyssey/integration-tests", path: "tests/integration/package.json", release: false },
];

const imageTags = [
  { image: "oh-manager", packageName: "@odyssey/manager" },
  { image: "oh-manager-api", packageName: "@odyssey/manager" },
  { image: "oh-server", packageName: "@odyssey/server" },
  { image: "oh-server-health-check-worker", packageName: "@odyssey/server" },
  { image: "oh-server-influx-publisher", packageName: "@odyssey/server" },
  { image: "oh-server-system-health-monitor", packageName: "@odyssey/server" },
];

function readPackage(entry) {
  const absolutePath = path.join(root, entry.path);
  const pkg = JSON.parse(readFileSync(absolutePath, "utf8"));
  return {
    ...entry,
    packageName: pkg.name,
    version: pkg.version,
    private: Boolean(pkg.private),
  };
}

function isSemver(version) {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version);
}

function checkPackageIdentity(entry) {
  if (entry.name !== "root" && entry.packageName !== entry.name) {
    return `${entry.path} has package name ${entry.packageName}, expected ${entry.name}`;
  }
  return null;
}

function checkVersions(entries) {
  const errors = [];

  for (const entry of entries) {
    const identityError = checkPackageIdentity(entry);
    if (identityError) {
      errors.push(identityError);
    }

    if (!entry.version || !isSemver(entry.version)) {
      errors.push(`${entry.path} has invalid semver version ${entry.version || "<missing>"}`);
    }
  }

  const managerVersions = entries.filter((entry) => entry.group === "manager").map((entry) => entry.version);
  if (new Set(managerVersions).size > 1) {
    errors.push(`manager fixed-version packages are not aligned: ${managerVersions.join(", ")}`);
  }

  return errors;
}

function buildVersionInfo(entries) {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));

  return {
    packages: entries.map(({ name, path, version, private: isPrivate, release, group }) => ({
      name,
      path,
      version,
      private: isPrivate,
      release,
      group: group || null,
    })),
    images: imageTags.map(({ image, packageName }) => {
      const pkg = byName.get(packageName);
      return {
        image,
        package: packageName,
        version: pkg?.version || "unknown",
        tags: pkg ? [`${image}:${pkg.version}`, `${image}:latest`] : [`${image}:unknown`],
      };
    }),
  };
}

function printHuman(info) {
  console.log("Odyssey Health versions");
  console.log("");
  for (const pkg of info.packages) {
    const releaseMarker = pkg.release ? "release" : "tooling";
    const groupMarker = pkg.group ? `, ${pkg.group}` : "";
    console.log(`- ${pkg.name}: ${pkg.version} (${releaseMarker}${groupMarker})`);
  }

  console.log("");
  console.log("Docker image tags");
  console.log("");
  for (const image of info.images) {
    console.log(`- ${image.image}: ${image.version} (${image.package})`);
  }
}

const args = new Set(process.argv.slice(2));
const entries = packages.map(readPackage);
const errors = checkVersions(entries);

if (args.has("--json")) {
  console.log(JSON.stringify(buildVersionInfo(entries), null, 2));
} else {
  printHuman(buildVersionInfo(entries));
}

if (args.has("--check")) {
  if (errors.length > 0) {
    console.error("");
    console.error("Version check failed:");
    for (const error of errors) {
      console.error(`- ${error}`);
    }
    process.exit(1);
  }

  console.log("");
  console.log("Version check passed.");
}
