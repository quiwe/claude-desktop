// ============================================================
// SkillManager — Orchestrates all skill subsystems
// ============================================================

import * as path from 'path';
import { app } from 'electron';
import { SkillLoader } from './skill-loader';
import { SkillMatcher, type MatchInput } from './skill-matcher';
import { PromptBuilder } from './prompt-builder';
import { ToolAccessManager } from './tool-access';
import type { BuiltPrompt, Skill, ToolAccess } from './types';

/**
 * Resolved skill context for a single message turn.
 */
export interface SkillContext {
  /** Skills that were activated */
  activeSkills: Skill[];
  /** Final system prompt to send to the model */
  builtPrompt: BuiltPrompt;
  /** Computed tool permissions */
  toolAccess: ToolAccess;
  /** Human-readable summary for UI */
  summary: string;
}

// ─── Singleton instance ─────────────────────────────────────────────────────────

let _instance: SkillManager | null = null

export function getSkillManager(): SkillManager {
  if (!_instance) {
    _instance = new SkillManager()
    _instance.initialize()
  }
  return _instance
}

// ─── SkillManager class ──────────────────────────────────────────────────────────

/**
 * Central SkillManager — singleton per main process.
 * Initialize once at app startup via getSkillManager().
 */
export class SkillManager {
  private loader: SkillLoader;
  private matcher: SkillMatcher;
  private promptBuilder: PromptBuilder;
  private toolAccessManager: ToolAccessManager;

  /** Whether the system is fully initialized */
  private initialized = false;

  /** Manually disabled skill names */
  private disabledSkills: Set<string> = new Set();

  constructor() {
    const builtinDir = path.join(app.getAppPath(), 'skills');
    const userDir = path.join(app.getPath('userData'), 'skills');
    this.loader = new SkillLoader([builtinDir, userDir]);
    this.matcher = new SkillMatcher(this.loader);
    this.promptBuilder = new PromptBuilder();
    this.toolAccessManager = new ToolAccessManager();
  }

  /**
   * Initialize: load all skills from disk.
   * Call once in the main process after app is ready.
   */
  initialize(): void {
    if (this.initialized) return;
    this.loader.loadAllSkills();
    this.initialized = true;
    console.log('[SkillManager] initialized');
  }

  /**
   * Force reload all skills (e.g., when user adds/changes a skill folder).
   */
  reload(): void {
    this.loader.reloadSkills();
    console.log('[SkillManager] reloaded');
  }

  /**
   * Set manually disabled/enabled skill names (from settings).
   * @param settings  Record of skill name → enabled (true/false)
   */
  setSkillSettings(settings: Record<string, boolean>): void {
    this.disabledSkills = new Set(
      Object.entries(settings)
        .filter(([, enabled]) => !enabled)
        .map(([name]) => name),
    )
    console.log('[SkillManager] disabled skills:', [...this.disabledSkills].join(', ') || '(none)')
  }

  /**
   * Get currently disabled skill names.
   */
  getDisabledSkills(): string[] {
    return [...this.disabledSkills]
  }

  /**
   * Set the global base system prompt (from app settings).
   */
  setBasePrompt(prompt: string): void {
    this.promptBuilder.setBasePrompt(prompt);
  }

  /**
   * Register a custom tool type.
   */
  registerTool(toolId: string): void {
    this.toolAccessManager.registerTool(toolId);
  }

  /**
   * Get all loaded skills (for UI picker).
   */
  getAllSkills(): Skill[] {
    return this.loader.getAllSkills();
  }

  /**
   * Get a specific skill by name.
   */
  getSkillByName(name: string): Skill | undefined {
    return this.loader.getSkillByName(name);
  }

  /**
   * Get the default skill.
   */
  getDefaultSkill(): Skill | undefined {
    return this.loader.getDefaultSkill();
  }

  /**
   * Get all registered tool IDs.
   */
  getRegisteredTools(): string[] {
    return this.toolAccessManager.getRegisteredTools();
  }

  /**
   * Get the skills directory path (for writing new skill folders).
   */
  getSkillsDir(): string {
    return this.loader.getSkillsDir();
  }

  /**
   * Main entry point: resolve skills + prompt + tools for a message.
   *
   * @param userMessage  The raw user input
   * @param tags         Optional tags (for future LLM-classifier use)
   * @returns            Full skill context for this turn
   */
  resolveForMessage(userMessage: string, tags?: string[]): SkillContext {
    const input: MatchInput = { content: userMessage, tags, disabledSkills: this.disabledSkills };

    // 1. Match skills
    const activeSkills = this.matcher.match(input);

    // 2. Build system prompt
    const builtPrompt = this.promptBuilder.build(activeSkills);

    // 3. Resolve tool permissions
    const toolAccess = this.toolAccessManager.resolve(activeSkills, this.getDefaultSkill());

    // 4. Summary
    const skillNames = activeSkills.map((s) => s.name).join(', ') || 'none';
    const promptSummary = this.promptBuilder.summarize(builtPrompt.promptSections);
    const toolSummary = this.toolAccessManager.summarize(toolAccess);

    const summary = `[Skills: ${skillNames}] [Prompt: ${promptSummary}] [${toolSummary}]`;

    return { activeSkills, builtPrompt, toolAccess, summary };
  }

  /**
   * Debug: explain match decision for a message.
   */
  explainMatch(userMessage: string, tags?: string[]): string {
    return this.matcher.explain({ content: userMessage, tags, disabledSkills: this.disabledSkills });
  }
}
