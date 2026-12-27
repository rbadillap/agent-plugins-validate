import type { Problem, Rule, SchemaError } from "../engine/types.ts";

export const hooksTopLevel: Rule = {
  id: "hooks-top-level",
  level: "error",
  section: "7.3.1",
  effect:
    "Clients that follow the spec disable portable hooks for this plugin.",
  appliesTo: "hooks",
  check: () => [],
  claim(error: SchemaError): Problem | undefined {
    if (error.path.length === 1 && error.keyword === "additionalProperties") {
      return {
        path: error.path,
        current: error.value,
        fix: 'remove fields other than "$schema" and "hooks"',
      };
    }
    if (
      error.path.length === 1 &&
      error.path[0] === "hooks" &&
      (error.keyword === "type" || error.keyword === "required")
    ) {
      return {
        path: error.path,
        current: error.value,
        fix:
          error.keyword === "required"
            ? 'add "hooks" as an object, e.g. {}'
            : "use an object keyed by hook event",
      };
    }
    return undefined;
  },
};
