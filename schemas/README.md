# Vendored schemas

Each folder holds the official Agent Plugins JSON Schemas for one released version of the specification, exactly as published. The Action never fetches a schema at runtime.

```text
schemas/<version>/
├── plugin.schema.json
├── mcp.schema.json
├── hooks.schema.json (when defined by that version)
├── SHA256SUMS
├── LICENSE
└── NOTICE.md
```

`make check-schemas` recomputes every `SHA256SUMS` and fails on any mismatch, or on a schema file that no checksum line lists. Never edit a vendored schema.

The 1.0.0 directory contains the plugin and MCP schemas; the 1.1.0 directory also contains the portable hooks schema. The 1.1.0 schemas are copied unchanged from the `v1.1.0` tag at commit `3d00b03add3144cf21697ece5b233cb2af41d886`; see that version's `NOTICE.md` for provenance.

## Adding a version

Release tags only. Never fetch from a branch, and never vendor a draft version.

1. Fetch the schemas from the spec repository ([agentplugins/agent-plugins-spec](https://github.com/agentplugins/agent-plugins-spec)) at the release tag, `schemas/<version>/`. Also copy `LICENSES/Apache-2.0.txt` from the same tag as `LICENSE`.
2. Create `schemas/<version>/` with the schemas published for that version. Each schema's `$id` must be `https://agent-plugins.org/schemas/<version>/<file>`; a test checks it.
3. Write `SHA256SUMS` in `shasum -a 256` format, one line per schema.
4. Write `NOTICE.md` with the source, tag, commit, date fetched and license.
5. In the PR, state the tag, the commit and the date.
