// ============================================================
// PromptBuilder — Assembles system prompt from base + skills
// ============================================================

import type { BuiltPrompt, PromptSections, Skill } from './types';

const SECTION_DIVIDER = '\n\n---\n\n';
const MAX_TOTAL_INSTRUCTION_CHARS = 8000;

/**
 * Builds the final system prompt from:
 * 1. A base (global) system prompt
 * 2. Activated skills' SKILL.md content
 * 3. Skill-specific prefix instructions
 */
export class PromptBuilder {
  constructor(private baseSystemPrompt: string = '') {}

  /**
   * Update the base system prompt (e.g., from app settings).
   */
  setBasePrompt(prompt: string): void {
    this.baseSystemPrompt = prompt;
  }

  /**
   * Build the full system prompt from active skills.
   *
   * @param activeSkills  Skills selected by SkillMatcher (ordered by priority)
   * @returns              Assembled prompt + metadata
   */
  build(activeSkills: Skill[]): BuiltPrompt {
    const prefixes: string[] = [];
    const instructions: string[] = [];
    const activeSkillNames: string[] = [];

    for (const skill of activeSkills) {
      activeSkillNames.push(skill.name);

      if (skill.systemPromptPrefix) {
        prefixes.push(skill.systemPromptPrefix);
      }

      if (skill.instruction) {
        instructions.push(skill.instruction);
      }
    }

    // Assemble in deterministic order: base → prefixes → instructions
    const sections: PromptSections = {
      base: this.baseSystemPrompt,
      prefixes,
      instructions,
    };

    let systemPrompt = '';

    if (this.baseSystemPrompt.trim()) {
      systemPrompt += this.baseSystemPrompt.trim();
    }

    if (prefixes.length > 0) {
      if (systemPrompt) systemPrompt += SECTION_DIVIDER;
      systemPrompt += prefixes.join('\n\n');
    }

    if (instructions.length > 0) {
      if (systemPrompt) systemPrompt += SECTION_DIVIDER;
      systemPrompt += instructions.join(SECTION_DIVIDER);
    }

    // Truncate if too long (preserves prefix + last instruction)
    if (systemPrompt.length > MAX_TOTAL_INSTRUCTION_CHARS) {
      systemPrompt = this.truncate(systemPrompt, MAX_TOTAL_INSTRUCTION_CHARS);
    }

    return {
      systemPrompt,
      promptSections: sections,
      activeSkills,
    };
  }

  /**
   * Simple truncation: keep start + end, drop middle.
   * Keeps base prompt and the last instruction intact.
   */
  private truncate(prompt: string, maxLen: number): string {
    if (prompt.length <= maxLen) return prompt;

    const baseLen = (this.baseSystemPrompt?.length ?? 0) + SECTION_DIVIDER.length;
    const keepStart = Math.min(baseLen + 500, Math.floor(maxLen * 0.3));
    const keepEnd = Math.floor(maxLen * 0.4);

    const start = prompt.slice(0, keepStart);
    const end = prompt.slice(-keepEnd);

    return (
      start +
      `\n\n[... ${prompt.length - keepStart - keepEnd} characters truncated for length ...]\n\n` +
      end
    );
  }

  /**
   * Generate a human-readable summary of the current prompt composition.
   * Useful for UI display.
   */
  summarize(sections: PromptSections): string {
    const parts: string[] = [];
    if (sections.base) parts.push('base');
    if (sections.prefixes.length) parts.push('prefixes');
    if (sections.instructions.length) parts.push(`${sections.instructions.length} skill instruction(s)`);
    return parts.join(' + ') || 'empty';
  }
}
