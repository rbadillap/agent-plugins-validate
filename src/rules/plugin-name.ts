import type {
  Claim,
  Problem,
  Rule,
  RuleContext,
  SchemaError,
} from "../engine/types.ts";
import { shownName } from "./util.ts";

/** Owns the character, start/end, repetition and length rules of a non-empty `name`. */
export const pluginName: Rule = {
  id: "plugin-name",
  level: "error",
  section: "5.5",
  effect:
    "Clients that follow the spec reject the plugin and load none of its components.",
  appliesTo: "plugin",
  check(): Problem[] {
    return [];
  },
  claim(error: SchemaError, ctx: RuleContext): Claim | undefined {
    if (error.path.length !== 1 || error.path[0] !== "name") return undefined;
    const name = error.value;
    if (typeof name !== "string" || name === "") return undefined;
    if (
      error.keyword !== "pattern" &&
      error.keyword !== "maxLength" &&
      error.keyword !== "not"
    ) {
      return undefined;
    }
    const parent = error.parentSchema;
    const pattern = parent?.pattern;
    const forbidden = parent?.not as { pattern?: unknown } | undefined;
    if (error.keyword === "not") {
      if (typeof pattern === "string" && !new RegExp(pattern, "u").test(name))
        return "drop";
    } else if (error.keyword === "maxLength") {
      if (
        (typeof pattern === "string" && !new RegExp(pattern, "u").test(name)) ||
        (typeof forbidden?.pattern === "string" &&
          new RegExp(forbidden.pattern, "u").test(name))
      )
        return "drop";
    }
    return {
      path: ["name"],
      current: name,
      ...shownName(name),
      fix:
        ctx.specVersion === "1.1.0"
          ? 'use lowercase letters, digits, hyphens and periods, starting and ending with a letter or digit, without "--" or "..", e.g. "my-plugin"'
          : 'use lowercase kebab-case of 1–64 characters (a-z, 0-9, "-" and "."), starting and ending with a letter or digit, e.g. "my-plugin"',
    };
  },
};
