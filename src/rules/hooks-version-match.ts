import type { Problem, Rule, RuleContext } from "../engine/types.ts";
import { canonicalSchema } from "./schema-version.ts";

export const hooksVersionMatch: Rule = {
  id: "hooks-version-match",
  level: "error",
  section: "7.3.2",
  effect:
    "Clients that follow the spec disable portable hooks for this plugin.",
  appliesTo: "hooks",
  check(ctx: RuleContext): Problem[] {
    const pluginVersion = ctx.sibling?.specVersion;
    if (ctx.specVersion === null || pluginVersion === undefined) return [];
    if (ctx.specVersion === pluginVersion) return [];
    return [
      {
        path: ["$schema"],
        current: canonicalSchema(ctx.specVersion, "hooks"),
        currentText: JSON.stringify(canonicalSchema(ctx.specVersion, "hooks")),
        fix: `upgrade plugin.json to Agent Plugins ${ctx.specVersion} so it matches hooks.json`,
      },
    ];
  },
};
