import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCKFILE_PATH = join(ROOT_DIR, "pnpm-lock.yaml");
const WORKER_ARTIFACT_DIR = join(
  ROOT_DIR,
  ".aws-sam",
  "build",
  "DocumentUploadWorkerFunction",
);
const CANVAS_PACKAGE = "@napi-rs/canvas";
const CANVAS_LINUX_X64_GNU_PACKAGE = "@napi-rs/canvas-linux-x64-gnu";
const PDF_WORKER_SOURCE = join(
  ROOT_DIR,
  "node_modules",
  "pdfjs-dist",
  "legacy",
  "build",
  "pdf.worker.mjs",
);
const PDF_WORKER_DEST = join(WORKER_ARTIFACT_DIR, "pdf.worker.mjs");
const PDFJS_ASSET_DIRS = ["standard_fonts", "cmaps", "wasm"];

function resolveLockedVersion(packageName) {
  const lockfile = readFileSync(LOCKFILE_PATH, "utf8");
  const escapedName = packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = lockfile.match(new RegExp(`\\n  '${escapedName}@([^']+)':`));

  if (!match) {
    throw new Error(
      `Could not resolve ${packageName} version from pnpm-lock.yaml`,
    );
  }

  return match[1].trim();
}

function runCommand(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
  });

  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed: ${result.stderr || result.stdout}`,
    );
  }

  return result.stdout.trim();
}

function installPackedPackage(packageName, version, packDir) {
  const tarballName = runCommand(
    "npm",
    ["pack", `${packageName}@${version}`, "--pack-destination", packDir],
    ROOT_DIR,
  )
    .split("\n")
    .at(-1);

  if (!tarballName) {
    throw new Error(`npm pack did not produce a tarball for ${packageName}`);
  }

  const destination = join(WORKER_ARTIFACT_DIR, "node_modules", packageName);
  mkdirSync(destination, { recursive: true });
  runCommand(
    "tar",
    [
      "-xzf",
      join(packDir, tarballName),
      "-C",
      destination,
      "--strip-components=1",
    ],
    ROOT_DIR,
  );
}

function assertInstalled(packageName) {
  const packageDir = join(WORKER_ARTIFACT_DIR, "node_modules", packageName);

  if (!existsSync(packageDir)) {
    throw new Error(
      `${packageName} was not installed into ${WORKER_ARTIFACT_DIR}`,
    );
  }
}

if (!existsSync(join(WORKER_ARTIFACT_DIR, "worker.js"))) {
  throw new Error(
    `Worker build artifact not found at ${WORKER_ARTIFACT_DIR}. Run sam build first.`,
  );
}

const canvasVersion = resolveLockedVersion(CANVAS_PACKAGE);
const linuxBinaryVersion = resolveLockedVersion(CANVAS_LINUX_X64_GNU_PACKAGE);

if (canvasVersion !== linuxBinaryVersion) {
  throw new Error(
    `Lockfile version mismatch: ${CANVAS_PACKAGE}@${canvasVersion} vs ${CANVAS_LINUX_X64_GNU_PACKAGE}@${linuxBinaryVersion}`,
  );
}

rmSync(join(WORKER_ARTIFACT_DIR, "node_modules"), {
  recursive: true,
  force: true,
});
rmSync(join(WORKER_ARTIFACT_DIR, "package.json"), { force: true });
rmSync(join(WORKER_ARTIFACT_DIR, "package-lock.json"), { force: true });

mkdirSync(WORKER_ARTIFACT_DIR, { recursive: true });
writeFileSync(
  join(WORKER_ARTIFACT_DIR, "package.json"),
  `${JSON.stringify(
    {
      name: "document-upload-worker",
      private: true,
      dependencies: {
        [CANVAS_PACKAGE]: canvasVersion,
        [CANVAS_LINUX_X64_GNU_PACKAGE]: linuxBinaryVersion,
      },
    },
    null,
    2,
  )}\n`,
);

const packDir = mkdtempSync(join(tmpdir(), "worker-native-deps-"));

try {
  installPackedPackage(CANVAS_PACKAGE, canvasVersion, packDir);
  installPackedPackage(
    CANVAS_LINUX_X64_GNU_PACKAGE,
    linuxBinaryVersion,
    packDir,
  );
} finally {
  rmSync(packDir, { recursive: true, force: true });
}

assertInstalled(CANVAS_PACKAGE);
assertInstalled(CANVAS_LINUX_X64_GNU_PACKAGE);

if (!existsSync(PDF_WORKER_SOURCE)) {
  throw new Error(`PDF.js worker file not found at ${PDF_WORKER_SOURCE}`);
}

copyFileSync(PDF_WORKER_SOURCE, PDF_WORKER_DEST);

if (!existsSync(PDF_WORKER_DEST)) {
  throw new Error(`Failed to copy pdf.worker.mjs into ${WORKER_ARTIFACT_DIR}`);
}

for (const dirName of PDFJS_ASSET_DIRS) {
  const source = join(ROOT_DIR, "node_modules", "pdfjs-dist", dirName);
  const destination = join(WORKER_ARTIFACT_DIR, dirName);

  if (!existsSync(source)) {
    throw new Error(`PDF.js asset directory not found at ${source}`);
  }

  rmSync(destination, { recursive: true, force: true });
  cpSync(source, destination, { recursive: true });
}

console.log(
  `Packaged ${CANVAS_PACKAGE}@${canvasVersion}, ${CANVAS_LINUX_X64_GNU_PACKAGE}@${linuxBinaryVersion}, pdf.worker.mjs and PDF.js assets into ${WORKER_ARTIFACT_DIR}`,
);
