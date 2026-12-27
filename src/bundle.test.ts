import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import reportSchema from "../docs/report.schema.json" with { type: "json" };

const root = fileURLToPath(new URL("../", import.meta.url));

// The engine depends on packages with several builds (jsonc-parser has a UMD one that can't be
// bundled). This builds the engine the way `make build` does and runs the result, so a change to the
// build flags can't break the bundle unnoticed.
test("the bundled engine runs", () => {
  const dir = mkdtempSync(join(tmpdir(), "apv-bundle-"));
  try {
    const entry = join(dir, "entry.ts");
    const out = join(dir, "out.mjs");
    const engine = fileURLToPath(new URL("./engine/check.ts", import.meta.url));
    const text = JSON.stringify({
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: {
        docs: { type: "http", url: "https://docs.example.com/mcp" },
      },
    });

    test("the bundled Action writes a v2 hooks report and isolates handler errors", () => {
      const dir = mkdtempSync(join(tmpdir(), "apv-action-bundle-"));
      try {
        const workspace = join(dir, "workspace");
        const runnerTemp = join(dir, "runner-temp");
        const bundle = join(dir, "action.mjs");
        mkdirSync(workspace);
        mkdirSync(runnerTemp);
        const build = spawnSync(
          "make",
          ["-s", "build", "ENTRY=src/main.ts", `OUT=${bundle}`],
          { cwd: root, encoding: "utf8" },
        );
        assert.equal(build.status, 0, build.stderr);

        writeFileSync(
          join(workspace, "plugin.json"),
          JSON.stringify({
            $schema:
              "https://agent-plugins.org/schemas/1.1.0/plugin.schema.json",
            name: "example-plugin",
          }),
        );
        const runAction = (step: string) => {
          const output = join(dir, `${step}.output`);
          const summary = join(dir, `${step}.summary`);
          writeFileSync(output, "");
          writeFileSync(summary, "");
          return spawnSync(process.execPath, [bundle], {
            cwd: workspace,
            encoding: "utf8",
            env: {
              ...process.env,
              GITHUB_WORKSPACE: workspace,
              RUNNER_TEMP: runnerTemp,
              GITHUB_ACTION: step,
              GITHUB_EVENT_NAME: "pull_request",
              GITHUB_OUTPUT: output,
              GITHUB_STEP_SUMMARY: summary,
            },
          });
        };
        const validHooks = {
          $schema: "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
          hooks: { Stop: [{ command: "node" }] },
        };
        writeFileSync(
          join(workspace, "hooks.json"),
          JSON.stringify(validHooks),
        );
        const valid = runAction("valid");
        assert.equal(valid.status, 0, valid.stderr);
        const validReport = JSON.parse(
          readFileSync(
            join(runnerTemp, "agent-plugins-validate", "valid", "report.json"),
            "utf8",
          ),
        ) as { reportVersion: number; files: { kind: string }[] };
        const validateReport = new (
          Ajv2020 as unknown as typeof Ajv2020.default
        )({ strict: false }).compile(reportSchema);
        assert.ok(validateReport(validReport));
        assert.equal(validReport.reportVersion, 2);
        assert.deepEqual(
          validReport.files.map((file) => file.kind),
          ["plugin", "hooks"],
        );

        writeFileSync(
          join(workspace, "hooks.json"),
          JSON.stringify({
            ...validHooks,
            hooks: { Stop: [{ command: "node" }, { args: ["x"] }] },
          }),
        );
        const invalid = runAction("invalid");
        assert.equal(invalid.status, 1);
        const annotations = invalid.stdout
          .split("\n")
          .filter((line) => line.startsWith("::error file="));
        assert.equal(annotations.length, 1, invalid.stdout);
        assert.match(
          annotations[0] ?? "",
          /hooks\.Stop\[1\]\.command is missing/,
        );
        assert.doesNotMatch(annotations[0] ?? "", /\bnode\b|"x"|\bargs\b/);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
    const plugin = JSON.stringify({
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      name: "example-plugin",
    });
    writeFileSync(
      entry,
      `import { check } from ${JSON.stringify(engine)};
console.log(JSON.stringify(check({ root: "", plugin: { path: "plugin.json", text: ${JSON.stringify(plugin)} }, mcp: { path: "mcp.json", text: ${JSON.stringify(text)} } }).findings));`,
    );
    const build = spawnSync(
      "make",
      ["-s", "build", `ENTRY=${entry}`, `OUT=${out}`],
      {
        cwd: root,
        encoding: "utf8",
      },
    );
    assert.equal(build.status, 0, build.stderr);
    const run = spawnSync(process.execPath, [out], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const findings = JSON.parse(run.stdout) as {
      rule: string;
      fix: string;
      line: number;
    }[];
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.rule, "mcp-server-type");
    assert.equal(findings[0]?.fix, 'use "streamable-http"');
    assert.equal(findings[0]?.line, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
