import type { Problem, Rule, RuleContext } from "../engine/types.ts";
import { isObject, shownName } from "./util.ts";

// At least two dot-separated labels of letters, digits and hyphens.
const REVERSE_DOMAIN = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

export const extensionsNamespace: Rule = {
  id: "extensions-namespace",
  level: "warning",
  section: "8",
  sections: { mcp: "8.1" },
  effect:
    "Clients ignore a namespace they don't implement, so this only matters to the client that owns it.",
  appliesTo: "both",
  check(ctx: RuleContext): Problem[] {
    if (!ctx.parsed.ok || !isObject(ctx.parsed.value)) return [];
    const extensionsByPath: { path: (string | number)[]; value: unknown }[] =
      [];
    if (ctx.kind === "plugin") {
      extensionsByPath.push({
        path: ["extensions"],
        value: ctx.parsed.value.extensions,
      });
    } else if (
      ctx.kind === "mcp" &&
      ctx.specVersion === "1.1.0" &&
      isObject(ctx.parsed.value.mcpServers)
    ) {
      for (const [name, server] of Object.entries(
        ctx.parsed.value.mcpServers,
      )) {
        if (isObject(server)) {
          extensionsByPath.push({
            path: ["mcpServers", name, "extensions"],
            value: server.extensions,
          });
        }
      }
    } else if (ctx.kind === "hooks" && isObject(ctx.parsed.value.hooks)) {
      for (const [event, handlers] of Object.entries(ctx.parsed.value.hooks)) {
        if (!Array.isArray(handlers)) continue;
        handlers.forEach((handler, index) => {
          if (isObject(handler)) {
            extensionsByPath.push({
              path: ["hooks", event, index, "extensions"],
              value: handler.extensions,
            });
          }
        });
      }
    }
    return extensionsByPath.flatMap(({ path, value }) => {
      if (!isObject(value)) return [];
      return Object.keys(value)
        .filter((key) => !REVERSE_DOMAIN.test(key))
        .map((key) => ({
          path: [...path, key],
          current: key,
          ...shownName(key),
          fix:
            ctx.specVersion === "1.1.0"
              ? 'use the reverse domain of the client these settings are for, e.g. "com.example.myclient"'
              : 'the namespace is the reverse domain of the client these settings are for, e.g. "com.example.myclient" for a client at example.com. Use the namespace that client documents: the client reads its settings by this key, so a guessed name means it stops reading them',
        }));
    });
  },
};
