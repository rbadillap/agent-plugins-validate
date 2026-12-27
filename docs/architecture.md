# Architecture

## Flow

```text
manifests input ──► discover ──► read ──► engine ──► findings ──┬─► annotations
 (patterns)          (safe paths)  (text)   (pure)                ├─► job summary
                                                                  ├─► outputs + report.json
                                                                  └─► issues (opt-in, default branch only)
```

1. **Discover** turns the `manifests` patterns into plugin roots. Every path is resolved inside the checkout; anything that escapes it, or a symlink that leaves the repository, is rejected. Only bounded `plugin.json` and `mcp.json` files select roots. A selected plugin also loads an optional sibling `mcp.json` and root `hooks.json`; nested client-native hooks are not selected.
2. **Read** loads each file as text. Nothing is executed or imported.
3. **The engine** takes the text of one plugin's manifests (`plugin.json`, and if present `mcp.json` and `hooks.json`) and returns findings. It has no IO: no filesystem, no environment, no network. The same engine can later back a CLI or an editor check without changes.
4. **Reporters** turn findings into GitHub's native surfaces.
5. **Issues** run only when `open-issues` is `true` and the run is on the default branch.

## The engine

- **Parse** the JSON while keeping the source position of every value, so each finding points at an exact line.
- **Select the version** from each file's canonical `$schema`. Only versions vendored for that file kind under `schemas/` are supported. An unknown version produces a single `schema-version` finding and stops there for that file: the engine never guesses which rules apply. `hooks.json` is supported only with the 1.1.0 schema.
- **Validate** with the vendored JSON Schema (draft 2020-12, through Ajv).
- **Translate** each schema error into a rule's finding, with a concrete fix. Schema errors that a rule can't translate are a bug, caught by tests.
- **Run semantic rules** for requirements the schema can't express (for example, an MCP `command` must be a single token, and the `mcp.json` version must match `plugin.json`).

## Rules

A rule is a small module in `src/rules/`:

| Part | Example |
| --- | --- |
| `id` | `mcp-server-type` |
| `level` | `error` |
| `spec` | the URL of the applicable section in the specification version selected by `$schema` |
| `check` | finds the problems in a parsed manifest |
| `fix` | builds the concrete fix for each problem |

Each rule has fixtures in `fixtures/<rule-id>/`: at least one manifest that passes and one that fails, with the expected findings next to them. A fixture's kind is in its name: `x.plugin.json`, `x.mcp.json` (checked with a minimal `plugin.json` beside it), `x.hooks.json` (checked with a 1.1.0 plugin), or `x.mcp-only.json` (no `plugin.json`).

## Folder map

| Path | What lives there |
| --- | --- |
| `action.yml` | The Action's interface: inputs, outputs, runtime |
| `src/main.ts` | Entry point. Reads the inputs and the environment, and wires the steps together |
| `src/discover/` | Turns patterns into plugin roots safely and reads bounded companions. The only code that reads manifest files |
| `src/engine/` | Parsing, version selection, schema validation, error translation |
| `src/rules/` | One module per rule |
| `src/report/` | Annotations, job summary, outputs, JSON report. The only code that writes files |
| `src/github/` | Opt-in issues. `api.ts` is the only code that talks to the network |
| `schemas/<version>/` | Vendored official schemas, their checksum and Apache-2.0 notice |
| `fixtures/` | Pass and fail manifests per rule |
| `src/testing/` | Test support: the fixture loader shared by the tests. Never bundled |
| `dist/` | The bundled Action, built from `src/` and committed |
| `.github/workflows/` | CI by area, an always-reporting `gate`, releases |
| `docs/` | Design documents like this one |

Folders appear as their issue lands; the map describes the target layout.
