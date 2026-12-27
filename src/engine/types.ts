export type Level = "error" | "warning" | "notice";

export type FileKind = "plugin" | "mcp" | "hooks";

export type PathPart = string | number;

export type ServerType = "stdio" | "streamable-http" | "sse";

export interface Finding {
  rule: string;
  level: Level;
  file: string;
  field: string;
  current: string;
  fix: string;
  spec: string;
  line?: number;
}

/**
 * A manifest file the engine is given: its text, or the reason it can't be read. Discovery decides
 * which, so the engine never touches the filesystem.
 */
export type ManifestEntry =
  | { path: string; text: string }
  | {
      path: string;
      /**
       * `outside-root`: a symlink that resolves outside its plugin root. `not-a-file`: a directory,
       * a FIFO, a device. `missing`: the file isn't there, and the input said it should be.
       */
      unreadable: "outside-root" | "not-a-file" | "missing";
      /** Describes the state for `current`, e.g. "directory" or "symbolic link (21 chars)". */
      detail?: string;
    };

export interface PluginInput {
  root: string;
  plugin?: ManifestEntry;
  mcp?: ManifestEntry;
  hooks?: ManifestEntry;
}

export interface CheckResult {
  findings: Finding[];
  /**
   * For each finding, the keys and indexes of its field, as they are in the file. `field` writes
   * keys that are not plain as "[…]", so two different keys can look the same there; this cannot.
   * It identifies a finding (the issues use it) and is never printed.
   */
  paths: PathPart[][];
  files: { file: string; kind: FileKind; specVersion: string | null }[];
}

export type ParseResult =
  | { ok: true; value: unknown }
  | { ok: false; message: string };

/** A problem found by a rule. The engine turns it into a Finding. */
export interface Problem {
  path: PathPart[];
  /** The value the problem is about. `undefined` means it is missing. It is described, not repeated. */
  current: unknown;
  /**
   * Replaces the description of `current`. Only for text that can't hold free text: a value from a
   * closed set (a transport name, a schema identifier), or a fixed phrase.
   */
  currentText?: string;
  fix: string;
  /** Overrides a rule's level when the same stable rule has version-specific consequences. */
  level?: Level;
  /** Overrides the rule's section, for a rule whose findings cite different sections. */
  section?: string;
}

/** A JSON Schema error, normalized so that `path` names the offending value itself. */
export interface SchemaError {
  keyword: string;
  /** Where the offending value is. For `required` this is the missing property. */
  path: PathPart[];
  /** Schema location relative to the schema document root, e.g. `#/$defs/stdioServer/required`. */
  schemaPath: string;
  params: Record<string, unknown>;
  /** The offending value, or `undefined` when it is missing. */
  value: unknown;
  /** The schema object that holds the failing keyword. */
  parentSchema: Record<string, unknown> | undefined;
  /** Set for errors found inside one entry of `mcpServers`. */
  server?: { name: string; value: unknown; branch: ServerType | null };
}

/** What a rule reports for a schema error it owns. `"drop"` owns the error and reports nothing for it. */
export type Claim = Problem | "drop";

export interface RuleContext {
  kind: FileKind;
  file: string;
  text: string;
  parsed: ParseResult;
  /** The declared spec version when this Action supports it, otherwise null. */
  specVersion: string | null;
  supportedVersions: readonly string[];
  /** For `mcp.json`: what is known about the `plugin.json` that goes with it. */
  sibling?: { present: boolean; specVersion: string | null };
}

export interface Rule {
  id: string;
  level: Level;
  /** Section id in the specification, e.g. "7.2.1". */
  section: string;
  /** Overrides `section` for one kind of file. */
  sections?: Partial<Record<FileKind, string>>;
  /** Plain-language consequence, shown by the reporters. */
  effect: string;
  /** Overrides `effect` for one kind of file. */
  effects?: Partial<Record<FileKind, string>>;
  /** Overrides the consequence when a version-dependent finding is an error. */
  errorEffects?: Partial<Record<FileKind, string>>;
  appliesTo: FileKind | "both";
  /** A gate runs before the schema and stops the checks of that file when it finds a problem. */
  gate?: true;
  /** Semantic checks the schema can't express. */
  check(ctx: RuleContext): Problem[];
  /** Takes ownership of a schema error, and says what to report for it. */
  claim?(error: SchemaError, ctx: RuleContext): Claim | undefined;
}
