import type {
  Problem,
  Rule,
  RuleContext,
  SchemaError,
} from "../engine/types.ts";

/** Owns type errors of `extensions` itself and of the value of each namespace. */
export const extensionsType: Rule = {
  id: "extensions-type",
  level: "warning",
  section: "8.1",
  effect:
    "Clients that follow the spec report this field, ignore it and keep loading the plugin.",
  errorEffects: {
    plugin: "Clients that follow the spec reject the plugin.",
    mcp: "Clients that follow the spec skip this server.",
    hooks: "Clients that follow the spec skip this handler.",
  },
  appliesTo: "both",
  check(): Problem[] {
    return [];
  },
  claim(error: SchemaError, ctx: RuleContext): Problem | undefined {
    const extensionsPath =
      ctx.kind === "plugin"
        ? error.path[0] === "extensions"
        : ctx.kind === "mcp"
          ? error.path[0] === "mcpServers" && error.path[2] === "extensions"
          : error.path[0] === "hooks" && error.path[3] === "extensions";
    if (error.keyword !== "type" || !extensionsPath) {
      return undefined;
    }
    const relativeLength =
      ctx.kind === "plugin"
        ? error.path.length
        : ctx.kind === "mcp"
          ? error.path.length - 2
          : error.path.length - 3;
    if (relativeLength === 1) {
      return {
        path: error.path,
        current: error.value,
        fix: 'use an object keyed by namespace, e.g. {"com.example.client": {}}',
        ...(ctx.specVersion === "1.1.0" ? { level: "error" as const } : {}),
      };
    }
    if (relativeLength === 2) {
      return {
        path: error.path,
        current: error.value,
        fix: "use an object, e.g. {}",
        ...(ctx.specVersion === "1.1.0" ? { level: "error" as const } : {}),
      };
    }
    return undefined;
  },
};
