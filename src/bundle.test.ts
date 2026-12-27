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

    test("the bundled Action isolates hooks gates and reports component-specific consequences", () => {
      const dir = mkdtempSync(join(tmpdir(), "apv-hook-gates-"));
      try {
        const workspace = join(dir, "workspace");
        const runnerTemp = join(dir, "temp");
        const bundle = join(root, "dist/index.js");
        mkdirSync(workspace);
        mkdirSync(runnerTemp);
        const schema = (version: string, kind: string) =>
          `https://agent-plugins.org/schemas/${version}/${kind}.schema.json`;
        const scenarios = [
          {
            pluginVersion: "1.0.0",
            hooks: "{",
            rule: "json-syntax",
            consequence: /disable portable hooks/,
            field: "(root)",
          },
          {
            pluginVersion: "1.0.0",
            hooks: "{}",
            rule: "schema-version",
            consequence: /disable portable hooks/,
            field: "$schema",
          },
          {
            pluginVersion: "1.1.0",
            hooks: JSON.stringify({
              $schema: schema("1.0.0", "hooks"),
              hooks: {},
            }),
            rule: "schema-version",
            consequence: /disable portable hooks/,
            field: "$schema",
          },
          {
            pluginVersion: "1.1.0",
            hooks: JSON.stringify({
              $schema: schema("1.1.0", "hooks"),
              hooks: { Stop: [{ command: "node", extensions: false }] },
            }),
            rule: "extensions-type",
            consequence: /skip this handler/,
            field: "hooks.Stop[0].extensions",
          },
          {
            pluginVersion: "1.1.0",
            hooks: JSON.stringify({
              $schema: schema("1.1.0", "hooks"),
              hooks: {
                Stop: [
                  { command: "node", extensions: { "com.example": false } },
                ],
              },
            }),
            rule: "extensions-type",
            consequence: /skip this handler/,
            field: "hooks.Stop[0].extensions.com.example",
          },
        ];
        for (const [index, scenario] of scenarios.entries()) {
          writeFileSync(
            join(workspace, "plugin.json"),
            JSON.stringify({
              $schema: schema(scenario.pluginVersion, "plugin"),
              name: "a",
            }),
          );
          writeFileSync(
            join(workspace, "mcp.json"),
            JSON.stringify({
              $schema: schema(scenario.pluginVersion, "mcp"),
              mcpServers: {},
            }),
          );
          writeFileSync(join(workspace, "hooks.json"), scenario.hooks);
          const step = `case${index}`;
          const run = spawnSync(process.execPath, [bundle], {
            cwd: workspace,
            encoding: "utf8",
            env: {
              ...process.env,
              INPUT_MANIFESTS: "plugin.json",
              "INPUT_OPEN-ISSUES": "false",
              GITHUB_WORKSPACE: workspace,
              RUNNER_TEMP: runnerTemp,
              GITHUB_ACTION: step,
              GITHUB_EVENT_NAME: "pull_request",
            },
          });
          assert.equal(run.status, 1, run.stderr);
          const report = JSON.parse(
            readFileSync(
              join(runnerTemp, "agent-plugins-validate", step, "report.json"),
              "utf8",
            ),
          ) as {
            findings: { rule: string; field: string; level: string }[];
            files: { kind: string; status: string }[];
          };
          assert.equal(report.findings.length, 1, scenario.hooks);
          assert.equal(report.findings[0]?.rule, scenario.rule);
          assert.equal(report.findings[0]?.field, scenario.field);
          assert.equal(report.findings[0]?.level, "error");
          assert.deepEqual(
            report.files.map((file) => [file.kind, file.status]),
            [
              ["plugin", "pass"],
              ["mcp", "pass"],
              ["hooks", "fail"],
            ],
          );
          const annotations = run.stdout
            .split("\n")
            .filter((line) => line.startsWith("::error file="));
          assert.equal(annotations.length, 1, run.stdout);
          assert.match(annotations[0] ?? "", scenario.consequence);
          assert.doesNotMatch(
            annotations[0] ?? "",
            /reject the plugin|turn off MCP/,
          );
        }
        writeFileSync(
          join(workspace, "plugin.json"),
          JSON.stringify({ $schema: schema("1.1.0", "plugin"), name: "a" }),
        );
        writeFileSync(
          join(workspace, "mcp.json"),
          JSON.stringify({ $schema: schema("1.1.0", "mcp"), mcpServers: {} }),
        );
        writeFileSync(
          join(workspace, "hooks.json"),
          JSON.stringify({
            $schema: schema("1.1.0", "hooks"),
            hooks: {
              SessionStart: [{ command: "node" }, { args: ["x"] }],
              Stop: [{ command: "node" }],
              UnknownEvent: [{ command: "node" }],
            },
          }),
        );
        const mixed = spawnSync(process.execPath, [bundle], {
          cwd: workspace,
          encoding: "utf8",
          env: {
            ...process.env,
            INPUT_MANIFESTS: "plugin.json",
            "INPUT_OPEN-ISSUES": "false",
            GITHUB_WORKSPACE: workspace,
            RUNNER_TEMP: runnerTemp,
            GITHUB_ACTION: "mixed",
            GITHUB_EVENT_NAME: "pull_request",
          },
        });
        assert.equal(mixed.status, 1, mixed.stderr);
        const mixedReport = JSON.parse(
          readFileSync(
            join(runnerTemp, "agent-plugins-validate", "mixed", "report.json"),
            "utf8",
          ),
        ) as {
          findings: { field: string; level: string }[];
        };
        assert.deepEqual(
          mixedReport.findings.map(({ field }) => field).sort(),
          ["hooks.SessionStart[1].command", "hooks.UnknownEvent"],
        );
        assert.ok(mixedReport.findings.every(({ level }) => level === "error"));
        assert.equal(
          mixed.stdout
            .split("\n")
            .filter((line) => line.startsWith("::error file=hooks.json"))
            .length,
          2,
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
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
