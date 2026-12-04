import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const workflowText = (fileName: string) =>
  readFileSync(join(process.cwd(), ".github", "workflows", fileName), "utf8");

/**
 * Returns the dedented body of the first `<key>: |` block that appears after
 * `marker` in the workflow, so the test runs the exact shell the job runs.
 */
const shellBlockAfter = (workflow: string, marker: string, key: string) => {
  const markerIndex = workflow.indexOf(marker);
  expect(markerIndex, `marker not found: ${marker}`).toBeGreaterThanOrEqual(0);
  const lines = workflow.slice(markerIndex).split("\n");
  const start = lines.findIndex((line) =>
    new RegExp(`^\\s*${key}: \\|\\s*$`).test(line),
  );
  expect(start, `no "${key}: |" block after ${marker}`).toBeGreaterThanOrEqual(0);
  const keyIndent = lines[start].search(/\S/);
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== "" && line.search(/\S/) <= keyIndent) break;
    body.push(line);
  }
  const indent = Math.min(
    ...body.filter((line) => line.trim()).map((line) => line.search(/\S/)),
  );
  return body.map((line) => line.slice(indent)).join("\n");
};

const tempDirs: string[] = [];
const makeTempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "photobook-workflow-"));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("GitHub workflow supply-chain controls", () => {
  it("pins every workflow action to an immutable commit SHA", () => {
    const workflows = [workflowText("deploy.yml"), workflowText("codeql.yml")]
      .join("\n")
      .split("\n")
      .filter((line) => !/^\s*#/.test(line));
    const actionReferences = workflows.flatMap((line) =>
      [...line.matchAll(/\buses:\s*([^\s#]+)/g)].map((match) => match[1]),
    );

    expect(actionReferences.length).toBeGreaterThan(0);
    for (const actionReference of actionReferences) {
      expect(actionReference).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  it("deploys the exact build image reference to the photobook service", () => {
    const deployWorkflow = workflowText("deploy.yml");
    const imageExport =
      "export PHOTOBOOK_IMAGE='${{ needs.build.outputs.image_ref }}'";

    expect(deployWorkflow).not.toMatch(/\b(?:photos|photobook):latest\b/);
    expect(deployWorkflow).not.toContain("type=raw,value=latest");
    expect(deployWorkflow).toContain("type=sha,format=long,prefix=");
    expect(deployWorkflow).toContain(imageExport);

    const exportIndex = deployWorkflow.indexOf(imageExport);
    const pullIndex = deployWorkflow.indexOf("docker compose pull photobook");
    const upIndex = deployWorkflow.indexOf("docker compose up -d photobook");

    expect(exportIndex).toBeGreaterThanOrEqual(0);
    expect(pullIndex).toBeGreaterThan(exportIndex);
    expect(upIndex).toBeGreaterThan(pullIndex);
  });

  it("rebuilds the runner stage for the scan, so `apk upgrade` is never a stale cache hit", () => {
    // A cached `apk upgrade` layer kept OpenSSL 3.5.9-r2 after Alpine shipped
    // 3.5.10-r0, so Trivy failed on a CVE that a fresh build no longer has.
    const deployWorkflow = workflowText("deploy.yml");
    const scanStart = deployWorkflow.indexOf("name: Build Docker image (load for scanning)");
    const scanEnd = deployWorkflow.indexOf("name: Run Trivy vulnerability scanner");
    expect(scanStart).toBeGreaterThanOrEqual(0);
    expect(scanEnd).toBeGreaterThan(scanStart);
    expect(deployWorkflow.slice(scanStart, scanEnd)).toMatch(/^\s*no-cache-filters: runner\s*$/m);

    // The filter names a stage: it must still be the one that runs `apk upgrade`.
    const dockerfile = readFileSync(join(process.cwd(), "Dockerfile"), "utf8");
    const runnerStart = dockerfile.search(/^FROM \S+ AS runner$/m);
    expect(runnerStart).toBeGreaterThanOrEqual(0);
    expect(dockerfile.slice(runnerStart)).toContain("apk upgrade");
  });

  it("emits a lowercase image reference, which Docker requires", () => {
    // github.repository keeps the owner's capitals (FlorentVotte/photos), and
    // `docker pull` rejects any repository name containing uppercase letters.
    const script = shellBlockAfter(
      workflowText("deploy.yml"),
      "id: image-ref",
      "run",
    );
    const dir = makeTempDir();
    const output = join(dir, "github_output");
    writeFileSync(output, "");

    const result = spawnSync("sh", ["-e", "-c", script], {
      env: {
        NODE_ENV: "test",
        PATH: process.env.PATH,
        REGISTRY: "ghcr.io",
        IMAGE_NAME: "FlorentVotte/photos",
        GITHUB_SHA: "97415bb7d54a99fc09edaace00a08e6f43b35bf6",
        GITHUB_OUTPUT: output,
      },
      encoding: "utf8",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(output, "utf8").trim()).toBe(
      "image_ref=ghcr.io/florentvotte/photos:97415bb7d54a99fc09edaace00a08e6f43b35bf6",
    );
  });

  describe("deploy script", () => {
    const expectedImage =
      "ghcr.io/florentvotte/photos:97415bb7d54a99fc09edaace00a08e6f43b35bf6";

    /** Runs the SSH deploy script against a fake `docker` that reports `runningImage`. */
    const runDeploy = (runningImage: string, containerId = "fake-container-id") => {
      const dir = makeTempDir();
      const bin = join(dir, "bin");
      const log = join(dir, "docker.log");
      mkdirSync(bin, { recursive: true });
      writeFileSync(
        join(bin, "docker"),
        [
          "#!/bin/sh",
          `echo "$*" >> "${log}"`,
          `if [ "$1 $2" = "compose ps" ]; then echo "${containerId}"; fi`,
          'if [ "$1" = "inspect" ]; then echo "$FAKE_RUNNING_IMAGE"; fi',
          "exit 0",
          "",
        ].join("\n"),
      );
      chmodSync(join(bin, "docker"), 0o755);

      const script = shellBlockAfter(
        workflowText("deploy.yml"),
        "name: Deploy via SSH",
        "script",
      )
        .replaceAll("${{ secrets.DEPLOY_PATH }}", dir)
        .replaceAll("${{ needs.build.outputs.image_ref }}", expectedImage);
      // A renamed secret or output would otherwise leave a literal `${{` behind.
      expect(script).not.toContain("${{");

      const result = spawnSync("sh", ["-c", script], {
        env: {
          NODE_ENV: "test",
          PATH: `${bin}:${process.env.PATH}`,
          FAKE_RUNNING_IMAGE: runningImage,
        },
        encoding: "utf8",
      });
      return { ...result, calls: readFileSync(log, "utf8") };
    };

    it("succeeds when the server runs the image it was just given", () => {
      const result = runDeploy(expectedImage);

      expect(result.status, result.stdout + result.stderr).toBe(0);
      expect(result.calls).toContain("compose up -d photobook");
    });

    it("fails loudly when the server keeps running another image", () => {
      // The incident: the server's own docker-compose.yml still pinned
      // photos:latest, so every "successful" deploy left the old container up.
      const result = runDeploy("ghcr.io/florentvotte/photos:latest");

      expect(result.status).not.toBe(0);
      expect(result.stdout).toContain("::error::");
      expect(result.stdout).toContain(expectedImage);
      expect(result.calls).not.toContain("image prune");
    });

    it("fails loudly when compose has no photobook container", () => {
      const result = runDeploy(expectedImage, "");

      expect(result.status).not.toBe(0);
      expect(result.stdout).toContain("::error::");
      expect(result.calls).not.toContain("image prune");
    });
  });
});
