// ============================================================
// ToolAccess — Merges tool permissions across multiple skills
// ============================================================

import type { Skill, ToolAccess, ToolPermissions } from './types';

/**
 * Global default tools available to all skills unless explicitly disabled.
 * In this app, since there's no real tool system yet, we define
 * a conceptual tool registry that can be extended later.
 */
export const GLOBAL_DEFAULT_TOOLS: string[] = [
  'read_file',
  'write_file',
  'run_terminal',
  'search_docs',
  'preview_web',
  'read_pdf',
  'list_directory',
];

/**
 * Merges tool permissions from a list of active skills.
 *
 * Rules:
 * 1. Start with global defaults
 * 2. Each skill can add enabledTools (union)
 * 3. Each skill's disabledTools override enabledTools (precedence)
 * 4. Later skills in the list (higher priority) take precedence
 */
export class ToolAccessManager {
  /** Additional tools registered beyond global defaults */
  private registry: Set<string> = new Set(GLOBAL_DEFAULT_TOOLS);

  constructor(private globalDefaults: string[] = GLOBAL_DEFAULT_TOOLS) {}

  /**
   * Register a new tool type (e.g., 'read_pdf', 'search_docs').
   * Call once at startup to extend the tool registry.
   */
  registerTool(toolId: string): void {
    this.registry.add(toolId);
  }

  /** Get all known tool IDs */
  getRegisteredTools(): string[] {
    return [...this.registry];
  }

  /**
   * Compute effective tool permissions for active skills.
   *
   * @param activeSkills  Skills selected by SkillMatcher (ordered)
   * @param defaultSkill  The fallback skill (used when no skill matches)
   */
  resolve(activeSkills: Skill[], defaultSkill?: Skill): ToolAccess {
    const effectiveSkills = activeSkills.length > 0 ? activeSkills : defaultSkill ? [defaultSkill] : [];

    // Start with global defaults
    const enabled = new Set<string>(this.globalDefaults);
    const disabled = new Set<string>();

    for (const skill of effectiveSkills) {
      // Add enabled tools (union)
      for (const tool of skill.enabledTools) {
        enabled.add(tool);
        this.registry.add(tool); // auto-register if unknown
      }

      // Remove disabled tools (override)
      for (const tool of skill.disabledTools) {
        enabled.delete(tool);
        disabled.add(tool);
      }
    }

    const allowed = [...enabled].sort();
    const blocked = [...disabled].sort();

    return {
      allowed,
      blocked,
      source: activeSkills.length > 0 ? 'skill' : defaultSkill ? 'default-skill' : 'global',
    };
  }

  /**
   * Check if a specific tool is allowed.
   */
  isAllowed(toolId: string, access: ToolAccess): boolean {
    return access.allowed.includes(toolId);
  }

  /**
   * Build a readable summary of current permissions.
   */
  summarize(access: ToolAccess): string {
    if (access.allowed.length === 0) {
      return `Tools: none (${access.source})`;
    }
    return `Tools (${access.source}): ${access.allowed.join(', ')}`;
  }
}
