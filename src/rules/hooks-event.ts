import type { Problem, Rule, SchemaError } from "../engine/types.ts";

const EVENTS = [
  "SessionStart",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "Stop",
];

export const hooksEvent: Rule = {
  id: "hooks-event",
  level: "warning",
  section: "7.3.2",
  effect:
    "Clients that follow the spec skip this hook event and continue loading other events.",
  appliesTo: "hooks",
  check: () => [],
  claim(error: SchemaError): Problem | undefined {
    if (
      error.path.length === 2 &&
      error.path[0] === "hooks" &&
      error.keyword === "additionalProperties"
    ) {
      return {
        path: error.path,
        current: error.value,
        fix: `use a defined hook event: ${EVENTS.join(", ")}`,
      };
    }
    if (
      error.path.length === 2 &&
      error.path[0] === "hooks" &&
      (error.keyword === "type" || error.keyword === "minItems")
    ) {
      return {
        path: error.path,
        current: error.value,
        fix:
          error.keyword === "minItems"
            ? 'add at least one handler object with a "command" field'
            : "use a nonempty array of handler objects",
      };
    }
    return undefined;
  },
};
