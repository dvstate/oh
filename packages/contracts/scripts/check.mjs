import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(packageRoot, "../..");
const schemasRoot = path.join(packageRoot, "schemas");
const examplesRoot = path.join(packageRoot, "examples");
const repoMissionExamplesRoot = path.join(repoRoot, "examples", "missions");
const generatedRoot = path.join(packageRoot, "generated");
const bannersOnly = process.argv.includes("--banners-only");

const generatedBannerPatterns = [
  "GENERATED FILE - DO NOT EDIT.",
  "This directory is generated",
  "This directory is generated from",
];

function listFiles(dir) {
  const entries = readdirSync(dir).flatMap((entry) => {
    const fullPath = path.join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      return listFiles(fullPath);
    }
    return [fullPath];
  });
  return entries.sort();
}

function relative(file) {
  return path.relative(packageRoot, file);
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function assertGeneratedFilesAreMarked() {
  const files = listFiles(generatedRoot);
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    if (!generatedBannerPatterns.some((pattern) => content.includes(pattern))) {
      throw new Error(`${relative(file)} is missing the generated-file banner`);
    }
  }
}

const schemaFiles = listFiles(schemasRoot).filter((file) => file.endsWith(".schema.json"));
const schemasByFile = new Map(schemaFiles.map((file) => [path.basename(file), readJson(file)]));
const schemaBaseNames = [...schemasByFile.keys()]
  .map((file) => file.replace(/\.schema\.json$/, ""))
  .sort((left, right) => right.length - left.length);

function schemaForExample(file) {
  const baseName = path.basename(file, ".json");
  const schemaBaseName = schemaBaseNames.find((candidate) => baseName === candidate || baseName.startsWith(`${candidate}-`));
  if (!schemaBaseName) {
    throw new Error(`${relative(file)} does not match a schema filename prefix`);
  }
  return schemasByFile.get(`${schemaBaseName}.schema.json`);
}

function resolveRef(ref, currentSchema) {
  const [filePart, pointer = ""] = ref.split("#");
  const schema = filePart ? schemasByFile.get(path.basename(filePart)) : currentSchema;
  if (!schema) {
    throw new Error(`unknown schema reference: ${ref}`);
  }

  if (!pointer) {
    return schema;
  }

  return pointer
    .replace(/^\//, "")
    .split("/")
    .reduce((value, segment) => value?.[segment.replace(/~1/g, "/").replace(/~0/g, "~")], schema);
}

function resolveRefWithRoot(ref, currentSchema) {
  const [filePart] = ref.split("#");
  const schemaRoot = filePart ? schemasByFile.get(path.basename(filePart)) : currentSchema;
  return {
    schema: resolveRef(ref, currentSchema),
    root: schemaRoot,
  };
}

function typeMatches(value, type) {
  switch (type) {
    case "array":
      return Array.isArray(value);
    case "boolean":
      return typeof value === "boolean";
    case "integer":
      return Number.isInteger(value);
    case "null":
      return value === null;
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "string":
      return typeof value === "string";
    default:
      throw new Error(`unsupported JSON Schema type: ${type}`);
  }
}

function validateValue(value, schema, currentSchema, location = "$") {
  const errors = [];
  if (!schema) {
    return [`${location}: unresolved schema`];
  }

  if (schema.$ref) {
    const resolved = resolveRefWithRoot(schema.$ref, currentSchema);
    return validateValue(value, resolved.schema, resolved.root, location);
  }

  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${location}: expected const ${JSON.stringify(schema.const)}`);
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${location}: expected one of ${schema.enum.map((item) => JSON.stringify(item)).join(", ")}`);
  }

  if (schema.anyOf && !schema.anyOf.some((candidate) => validateValue(value, candidate, currentSchema, location).length === 0)) {
    errors.push(`${location}: did not match any allowed schema`);
  }

  if (schema.oneOf && schema.oneOf.filter((candidate) => validateValue(value, candidate, currentSchema, location).length === 0).length !== 1) {
    errors.push(`${location}: did not match exactly one allowed schema`);
  }

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => typeMatches(value, type))) {
      errors.push(`${location}: expected type ${types.join(" | ")}`);
      return errors;
    }
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${location}: expected string length >= ${schema.minLength}`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${location}: expected string length <= ${schema.maxLength}`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${location}: expected string to match ${schema.pattern}`);
    }
    if (schema.format === "date-time" && Number.isNaN(Date.parse(value))) {
      errors.push(`${location}: expected date-time string`);
    }
    if (schema.format === "uri") {
      try {
        new URL(value);
      } catch {
        errors.push(`${location}: expected URI string`);
      }
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${location}: expected number >= ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${location}: expected number <= ${schema.maximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${location}: expected at least ${schema.minItems} items`);
    }
    if (schema.items) {
      value.forEach((item, index) => {
        errors.push(...validateValue(item, schema.items, currentSchema, `${location}[${index}]`));
      });
    }
  }

  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const properties = schema.properties || {};
    for (const name of schema.required || []) {
      if (!Object.hasOwn(value, name)) {
        errors.push(`${location}.${name}: required property is missing`);
      }
    }

    for (const [name, item] of Object.entries(value)) {
      if (properties[name]) {
        errors.push(...validateValue(item, properties[name], currentSchema, `${location}.${name}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${location}.${name}: additional property is not allowed`);
      } else if (schema.additionalProperties && schema.additionalProperties !== true) {
        errors.push(...validateValue(item, schema.additionalProperties, currentSchema, `${location}.${name}`));
      }
    }
  }

  return errors;
}

function assertExamplesMatchSchemas() {
  if (!existsSync(examplesRoot)) {
    return;
  }

  const validExamplesRoot = path.join(examplesRoot, "valid");
  const invalidExamplesRoot = path.join(examplesRoot, "invalid");
  const validExamples = existsSync(validExamplesRoot) ? listFiles(validExamplesRoot).filter((file) => file.endsWith(".json")) : [];
  const invalidExamples = existsSync(invalidExamplesRoot) ? listFiles(invalidExamplesRoot).filter((file) => file.endsWith(".json")) : [];

  for (const file of validExamples) {
    const schema = schemaForExample(file);
    const errors = validateValue(readJson(file), schema, schema);
    if (errors.length > 0) {
      throw new Error(`${relative(file)} should be valid but failed:\n${errors.join("\n")}`);
    }
  }

  for (const file of invalidExamples) {
    const schema = schemaForExample(file);
    const errors = validateValue(readJson(file), schema, schema);
    if (errors.length === 0) {
      throw new Error(`${relative(file)} should be invalid but passed`);
    }
  }

  if (existsSync(repoMissionExamplesRoot)) {
    const schema = schemasByFile.get("mission-export.schema.json");
    const files = listFiles(repoMissionExamplesRoot).filter((file) => file.endsWith(".json"));
    for (const file of files) {
      const errors = validateValue(readJson(file), schema, schema);
      if (errors.length > 0) {
        throw new Error(`${path.relative(repoRoot, file)} should be valid but failed:\n${errors.join("\n")}`);
      }
    }
  }
}

function compareTrees(left, right) {
  const leftFiles = listFiles(left).map((file) => path.relative(left, file)).sort();
  const rightFiles = listFiles(right).map((file) => path.relative(right, file)).sort();
  if (JSON.stringify(leftFiles) !== JSON.stringify(rightFiles)) {
    throw new Error("generated file list is stale; run pnpm --dir packages/contracts contracts:generate");
  }

  for (const file of leftFiles) {
    const leftContent = readFileSync(path.join(left, file), "utf8");
    const rightContent = readFileSync(path.join(right, file), "utf8");
    if (leftContent !== rightContent) {
      throw new Error(`${path.join("generated", file)} is stale; run pnpm --dir packages/contracts contracts:generate`);
    }
  }
}

assertGeneratedFilesAreMarked();

if (!bannersOnly) {
  assertExamplesMatchSchemas();

  const tempDir = mkdtempSync(path.join(os.tmpdir(), "odyssey-contracts-"));
  try {
    const result = spawnSync(process.execPath, [path.join(packageRoot, "scripts", "generate.mjs")], {
      cwd: packageRoot,
      env: { ...process.env, CONTRACTS_OUT_DIR: tempDir },
      encoding: "utf8",
    });

    if (result.status !== 0) {
      throw new Error(`contracts generation failed during check:\n${result.stdout}\n${result.stderr}`);
    }

    compareTrees(generatedRoot, tempDir);
  } finally {
    rmSync(tempDir, { force: true, recursive: true });
  }
}

console.log("[contracts] check passed");
