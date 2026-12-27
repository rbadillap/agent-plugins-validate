import type {
  Problem,
  Rule,
  RuleContext,
  SchemaError,
} from "../engine/types.ts";
import { commandFix } from "./mcp-command.ts";
import { isObject } from "./util.ts";

const COMMAND_FIX =
  'use one executable token, e.g. "node", or a plugin-relative path such as "./hooks/run"';

export const hooksHandler: Rule = {
  id: "hooks-handler",
  level: "error",
  section: "7.3.3",
  effect:
    "Clients that follow the spec skip this handler and continue loading other handlers.",
  appliesTo: "hooks",
  check(ctx: RuleContext): Problem[] {
    if (!ctx.parsed.ok || !isObject(ctx.parsed.value)) return [];
    const hooks = ctx.parsed.value.hooks;
    if (!isObject(hooks)) return [];
    const problems: Problem[] = [];
    for (const [event, handlers] of Object.entries(hooks)) {
      if (!Array.isArray(handlers)) continue;
      handlers.forEach((handler, index) => {
        if (!isObject(handler) || typeof handler.command !== "string") return;
        if (handler.command === "") return;
        if (commandFix(handler.command) !== null) {
          problems.push({
            path: ["hooks", event, index, "command"],
            current: handler.command,
            fix: COMMAND_FIX,
          });
        }
      });
    }
    return problems;
  },
  claim(error: SchemaError): Problem | undefined {
    if (
      error.path[0] !== "hooks" ||
      error.path.length < 3 ||
      error.path.includes("extensions")
    ) {
      return undefined;
    }
    if (error.path.length === 3 && error.keyword === "type") {
      return {
        path: error.path,
        current: error.value,
        fix: "use a handler object with a command field",
      };
    }
    if (
      error.path.length >= 4 &&
      (error.keyword === "required" ||
        error.keyword === "type" ||
        error.keyword === "minLength" ||
        error.keyword === "additionalProperties")
    ) {
      if (error.path[3] === "command") {
        return {
          path: error.path,
          current: error.value,
          fix:
            error.keyword === "required"
              ? `add "command" as a single executable token, e.g. "./hooks/run"`
              : COMMAND_FIX,
        };
      }
      if (error.path[3] === "args") {
        return {
          path: error.path,
          current: error.value,
          fix: 'use an array of strings for "args"',
        };
      }
      if (error.path.length === 4) {
        return {
          path: error.path,
          current: error.value,
          fix: "remove this field; handlers have only command, args and extensions",
        };
      }
    }
    return undefined;
  },
};
