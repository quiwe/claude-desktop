// ============================================================
// SkillMatcher — Matches user input against loaded skills
// ============================================================

import type { MatchResult, Skill, SkillLoader, TriggerRule } from './types';

// ============================================================
// Individual matchers
// ============================================================

function matchKeyword(content: string, keyword: string): boolean {
  return content.toLowerCase().includes(keyword.toLowerCase());
}

function matchRegex(content: string, pattern: string): boolean {
  try {
    const re = new RegExp(pattern, 'i');
    return re.test(content);
  } catch {
    return false;
  }
}

function matchTag(tags: string[], inputTags: string[]): boolean {
  return inputTags.some((t) => tags.includes(t));
}

/**
 * Score a single skill against user input.
 * Returns a MatchResult or null if no match.
 */
function scoreSkill(skill: Skill, content: string, inputTags: string[]): MatchResult | null {
  let matchedOn: MatchResult['matchedOn'] | null = null;
  let score = 0;

  // Priority boosts the base score
  const priorityBoost = skill.priority * 10;

  // 1. Regex triggers (highest weight)
  for (const trigger of skill.triggers) {
    if (trigger.regex && trigger.field !== 'tags') {
      if (matchRegex(content, trigger.regex)) {
        matchedOn = 'regex';
        score += 100 + priorityBoost;
      }
    }
  }

  // 2. Keyword triggers
  for (const trigger of skill.triggers) {
    if (trigger.keyword && trigger.field !== 'tags') {
      if (matchKeyword(content, trigger.keyword)) {
        matchedOn = matchedOn ?? 'keyword';
        score += 50 + priorityBoost;
      }
    }
  }

  // 3. Tag triggers
  for (const trigger of skill.triggers) {
    if (trigger.field === 'tags') {
      if (matchTag(skill.tags, inputTags)) {
        matchedOn = matchedOn ?? 'tag';
        score += 30 + priorityBoost;
      }
    }
  }

  // 4. Tag overlap (fuzzy)
  if (!matchedOn && skill.tags.length > 0) {
    const overlap = skill.tags.filter((t) =>
      inputTags.some((it) => it.toLowerCase() === t.toLowerCase()),
    );
    if (overlap.length > 0) {
      matchedOn = 'tag';
      score += overlap.length * 20 + priorityBoost;
    }
  }

  // 5. Description keyword fuzzy match
  if (!matchedOn && skill.description) {
    const words = content.toLowerCase().split(/\W+/).filter(Boolean);
    const descWords = skill.description.toLowerCase().split(/\W+/);
    const hit = words.some((w) => w.length > 2 && descWords.includes(w));
    if (hit) {
      matchedOn = 'keyword';
      score += 10 + priorityBoost;
    }
  }

  if (matchedOn && score > 0) {
    return { skill, matchedOn, score };
  }

  return null;
}

// ============================================================
// SkillMatcher class
// ============================================================

export interface MatchInput {
  content: string;
  tags?: string[];
  /** Skills to skip (manually disabled by user) */
  disabledSkills?: Set<string>;
}

export class SkillMatcher {
  constructor(private loader: SkillLoader) {}

  /**
   * Match user input against all loaded skills.
   * Returns skills sorted by score (desc), respecting multiEnable rules.
   *
   * If no skill matches, returns the default skill (fallback).
   */
  match(input: MatchInput): Skill[] {
    const { content, tags = [], disabledSkills } = input;
    const allSkills = this.loader.getAllSkills();

    const results: MatchResult[] = [];

    for (const skill of allSkills) {
      // Skip manually disabled skills (but always allow the default skill)
      if (disabledSkills?.has(skill.name) && skill.name !== 'default') continue;

      const result = scoreSkill(skill, content, tags);
      if (result) {
        results.push(result);
      }
    }

    // Sort by score descending
    results.sort((a, b) => b.score - a.score);

    // Filter out low-confidence matches (score < 10)
    const confident = results.filter((r) => r.score >= 10);

    // Build final skill list respecting multiEnable
    const selected: Skill[] = [];

    for (const result of confident) {
      const skill = result.skill;

      if (selected.length === 0) {
        // First selected skill — always include
        selected.push(skill);
        continue;
      }

      // If current skill has multiEnable=false, it blocks subsequent skills
      // unless they also have multiEnable=false
      const lastNonMulti = [...selected].reverse().find((s) => !s.multiEnable);

      if (lastNonMulti) {
        // A non-multiEnable skill is active — only add other non-multiEnable skills
        if (!skill.multiEnable) {
          // Add at the blocking position (sorted by score among themselves)
          const insertIdx = selected.findIndex((s) => !s.multiEnable);
          selected.splice(insertIdx, 0, skill);
        }
        // else: skip, this skill is blocked
      } else {
        // No blocking skill — append if multiEnable, or start a new block
        if (skill.multiEnable) {
          selected.push(skill);
        } else {
          // non-multiEnable skill acts as a gate — add it after current list
          selected.push(skill);
        }
      }
    }

    // Fallback to default skill if nothing matched
    if (selected.length === 0) {
      const def = this.loader.getDefaultSkill();
      if (def) {
        selected.push(def);
      } else {
        // No default skill found — return empty, let caller decide
        console.warn('[SkillMatcher] no default skill found, returning empty');
      }
    }

    return selected;
  }

  /**
   * Explain why a skill was (or was not) selected.
   * Useful for debugging and future LLM-classifier replacement.
   */
  explain(input: MatchInput): string {
    const { content, tags = [], disabledSkills } = input;
    const allSkills = this.loader.getAllSkills();
    const lines: string[] = [`Input: "${content.substring(0, 80)}${content.length > 80 ? '…' : ''}"`];

    for (const skill of allSkills) {
      const skipped = disabledSkills?.has(skill.name) && skill.name !== 'default'
      const result = scoreSkill(skill, content, tags);
      if (skipped) {
        lines.push(`  ⊘ ${skill.name} (manually disabled)`);
      } else if (result) {
        lines.push(`  ✓ ${skill.name} (score=${result.score}, matched=${result.matchedOn}, priority=${skill.priority})`);
      } else {
        lines.push(`  ✗ ${skill.name} (no match)`);
      }
    }

    const matched = this.match(input);
    lines.push(`Selected: ${matched.map((s) => s.name).join(', ') || '(none)'}`);
    return lines.join('\n');
  }
}
