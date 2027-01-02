import { applyCodexConfigPlan, parseCodexToml } from "./codex-config";
import {
  ParseError,
  parseJsonObject,
  resolveSettings,
  type MachinePaths,
} from "./fs";
import { isJsonObject, type JsonObject } from "./json-value";
import { parseLastSync, type SettingPath } from "./last-sync";
import { planSettingsSync, type Drift } from "./settings-sync-plan";

export type SettingsFile = { path: string; text: string };

export type SettingsPlan = {
  // The full text the agent's settings file should have.
  content: string;
  drift: Drift[];
  agentOnlySettingsToReport: SettingPath[];
  // Stored after the sync and handed back at the next one. Only the planner
  // that made it knows its shape.
  lastSync: unknown;
};

// Decides what one agent's settings file should hold, without touching disk.
export type SettingsPlanner = (input: {
  source: SettingsFile;
  // Null when the agent has no settings file.
  agentFile: SettingsFile | null;
  lastSync: unknown;
  machinePaths: MachinePaths;
  now: string;
}) => SettingsPlan;

// For a JSON settings file the agent saves to as well: agent-only settings
// stay, and drift is restored and reported.
export function planWithDrift(options: {
  mustMatchSource: readonly SettingPath[];
}): SettingsPlanner {
  return ({ source, agentFile, lastSync, machinePaths }) => {
    const agentSettings = agentFile === null ? null : parseSettings(agentFile);
    const plan = planSettingsSync({
      sourceSettings: resolveSettings(parseSettings(source), machinePaths),
      agentSettings,
      lastSync: parseLastSync(lastSync),
      mustMatchSource: options.mustMatchSource,
    });
    return {
      content: toContent(plan.settingsToWrite, agentSettings, agentFile),
      drift: plan.drift,
      agentOnlySettingsToReport: plan.agentOnlySettingsToReport,
      lastSync: plan.lastSync,
    };
  };
}

// For Codex's TOML config file: parses TOML, plans drift with
// planSettingsSync, and applies surgical edits plus [[hooks.<Event>]] blocks.
export function planCodexWithDrift(options: {
  mustMatchSource: readonly SettingPath[];
  reportAgentOnly?: boolean;
}): SettingsPlanner {
  return ({ source, agentFile, lastSync, now }) => {
    const sourceSettings = parseCodexToml(source.text, source.path);
    const agentSettings =
      agentFile === null
        ? null
        : parseCodexToml(agentFile.text, agentFile.path);
    const plan = planSettingsSync({
      sourceSettings,
      agentSettings,
      lastSync: parseLastSync(lastSync),
      mustMatchSource: options.mustMatchSource,
      reportAgentOnly: options.reportAgentOnly ?? true,
    });
    const applied = applyCodexConfigPlan({
      sourceText: source.text,
      existingText: agentFile?.text ?? "",
      settingsToWrite: plan.settingsToWrite,
      previousHookBlocks: extractHookBlocks(lastSync),
      timestamp: now,
    });
    const content =
      agentFile === null &&
      applied.content.length > 0 &&
      !applied.content.endsWith("\n")
        ? `${applied.content}\n`
        : applied.content;
    return {
      content,
      drift: plan.drift,
      agentOnlySettingsToReport: plan.agentOnlySettingsToReport,
      lastSync: { ...plan.lastSync, hookBlocks: applied.hookBlocks },
    };
  };
}

function extractHookBlocks(stored: unknown): string[] {
  if (!isJsonObject(stored) || !Array.isArray(stored.hookBlocks)) return [];
  return stored.hookBlocks.filter(
    (entry): entry is string => typeof entry === "string",
  );
}

// The agent's own formatting stays when its settings are already right.
function toContent(
  settingsToWrite: JsonObject,
  agentSettings: JsonObject | null,
  agentFile: SettingsFile | null,
): string {
  const isUpToDate =
    JSON.stringify(settingsToWrite) === JSON.stringify(agentSettings);
  return agentFile !== null && isUpToDate
    ? agentFile.text
    : JSON.stringify(settingsToWrite, null, 2) + "\n";
}

// The file may hold credentials, and the parser's own message quotes the text
// it choked on, so that message must not reach the error.
function parseSettings({ path, text }: SettingsFile): JsonObject {
  try {
    return parseJsonObject(text);
  } catch (err) {
    if (!(err instanceof ParseError)) throw err;
    throw new ParseError(
      `${path} is not a valid JSON object; settings were left unchanged. Fix the file and sync again.`,
    );
  }
}
