import type { Rule } from "../engine/types.ts";

export const hooksContainment: Rule = {
  id: "hooks-containment",
  level: "error",
  section: "7.3.2",
  effect:
    "Clients that follow the spec disable portable hooks for this plugin.",
  appliesTo: "hooks",
  check: () => [],
};
