// ============================================================
// Skill System Types
// ============================================================

/**
 * Raw config.json structure (loaded from disk)
 */
export interface SkillConfig {
  /** Unique identifier, must match folder name */
  name: string;
  /** Human-readable description for skill picker UI */
  description: string;
  /** Higher = evaluated first; default skill has priority 0 */
  priority: number;
  /** When this skill should auto-trigger */
  triggers?: TriggerRule[];
  /** Tags for keyword/classifier matching */
  tags?: string[];
  /** Whether this skill can stack with others (default: true) */
  multiEnable?: boolean;
  /** Tool IDs this skill explicitly enables */
  enabledTools?: string[];
  /** Tool IDs this skill explicitly disables */
  disabledTools?: string[];
  /** File path relative to skill folder (default: SKILL.md) */
  instructionFile?: string;
  /** Optional prefix injected before SKILL.md content */
  systemPromptPrefix?: string;
  /** Version string for future migration support */
  version?: string;
  /** Hide from UI skill picker (still functional) */
  hidden?: boolean;
}

/**
 * Trigger rule for auto-matching
 */
export interface TriggerRule {
  /** Plain keyword (case-insensitive) */
  keyword?: string;
  /** Regular expression pattern */
  regex?: string;
  /** Field to match against */
  field?: 'content' | 'tags' | 'any';
}

/**
 * Runtime Skill object (assembled from config + SKILL.md)
 */
export interface Skill {
  name: string;
  description: string;
  priority: number;
  triggers: TriggerRule[];
  tags: string[];
  multiEnable: boolean;
  enabledTools: string[];
  disabledTools: string[];
  instructionFile: string;
  systemPromptPrefix: string;
  version: string;
  hidden: boolean;
  /** Raw markdown content from SKILL.md */
  instruction: string;
  /** Absolute path to skill folder */
  path: string;
}

/**
 * Skill matching result
 */
export interface MatchResult {
  skill: Skill;
  matchedOn: 'keyword' | 'regex' | 'tag' | 'fallback';
  score: number;
}

/**
 * Final tool permission after merging multiple skills
 */
export interface ToolPermissions {
  enabled: Set<string>;
  disabled: Set<string>;
  globalDefault: string[];
}

/**
 * Prompt sections assembled by PromptBuilder
 */
export interface PromptSections {
  base: string;
  prefixes: string[];
  instructions: string[];
}

/**
 * Built system prompt with metadata
 */
export interface BuiltPrompt {
  systemPrompt: string;
  promptSections: PromptSections;
  activeSkills: Skill[];
}

/**
 * Tool access decision
 */
export interface ToolAccess {
  allowed: string[];
  blocked: string[];
  source: 'skill' | 'global' | 'default-skill';
}
