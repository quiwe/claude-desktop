// ============================================================
// SkillLoader — Scans, parses, and caches skill directories
// ============================================================

import * as fs from 'fs';
import * as path from 'path';
import type { Skill, SkillConfig } from './types';

const DEFAULT_INSTRUCTION_FILE = 'SKILL.md';
const DEFAULT_CONFIG_FILE = 'config.json';

/**
 * Loads and validates a single skill folder.
 * Returns null if the skill is invalid or unreadable.
 */
function loadSkillFromFolder(skillPath: string): Skill | null {
  const folderName = path.basename(skillPath);

  // 1. Read config.json
  const configPath = path.join(skillPath, DEFAULT_CONFIG_FILE);
  let rawConfig: SkillConfig;

  if (!fs.existsSync(configPath)) {
    console.warn(`[SkillLoader] ${folderName}: missing ${DEFAULT_CONFIG_FILE}, skipping`);
    return null;
  }

  try {
    const configText = fs.readFileSync(configPath, 'utf-8');
    rawConfig = JSON.parse(configText);
  } catch (err) {
    console.error(`[SkillLoader] ${folderName}: failed to parse ${DEFAULT_CONFIG_FILE}`, err);
    return null;
  }

  // 2. Read SKILL.md (or custom instruction file)
  const instructionFile = rawConfig.instructionFile ?? DEFAULT_INSTRUCTION_FILE;
  const instructionPath = path.join(skillPath, instructionFile);

  if (!fs.existsSync(instructionPath)) {
    console.warn(`[SkillLoader] ${folderName}: missing instruction file "${instructionFile}", skipping`);
    return null;
  }

  let instruction = '';
  try {
    instruction = fs.readFileSync(instructionPath, 'utf-8');
  } catch (err) {
    console.error(`[SkillLoader] ${folderName}: failed to read instruction file`, err);
    return null;
  }

  // 3. Assemble runtime Skill object with defaults
  return {
    name: rawConfig.name ?? folderName,
    description: rawConfig.description ?? '',
    priority: rawConfig.priority ?? 0,
    triggers: rawConfig.triggers ?? [],
    tags: rawConfig.tags ?? [],
    multiEnable: rawConfig.multiEnable ?? true,
    enabledTools: rawConfig.enabledTools ?? [],
    disabledTools: rawConfig.disabledTools ?? [],
    instructionFile,
    systemPromptPrefix: rawConfig.systemPromptPrefix ?? '',
    version: rawConfig.version ?? '1.0.0',
    hidden: rawConfig.hidden ?? false,
    instruction,
    path: skillPath,
  };
}

// ============================================================
// SkillLoader class
// ============================================================

export class SkillLoader {
  /** Map of skill name -> Skill */
  private cache: Map<string, Skill> = new Map();

  /** Directories to scan (built-in + user-writable) */
  private skillsDirs: string[] = [];

  /** Whether cache is valid */
  private valid = false;

  constructor(skillsDirs: string | string[]) {
    this.skillsDirs = Array.isArray(skillsDirs) ? skillsDirs : [skillsDirs];
  }

  getSkillsDirs(): string[] {
    return this.skillsDirs;
  }

  /**
   * Scan skills/ directory and load all valid skills.
   * Caches results; call reloadSkills() to force a re-scan.
   */
  loadAllSkills(): Skill[] {
    if (this.valid && this.cache.size > 0) {
      return Array.from(this.cache.values());
    }
    return this.reloadSkills();
  }

  /**
   * Force re-scan the skills directory.
   * Clears cache and re-validates all skills.
   */
  reloadSkills(): Skill[] {
    this.cache.clear();

    for (const skillsDir of this.skillsDirs) {
      if (!fs.existsSync(skillsDir)) {
        console.warn(`[SkillLoader] skills directory does not exist: ${skillsDir}`);
        continue;
      }

      let entries: string[];
      try {
        entries = fs.readdirSync(skillsDir);
      } catch (err) {
        console.error(`[SkillLoader] failed to read skills directory: ${skillsDir}`, err);
        continue;
      }

      for (const entry of entries) {
        const skillPath = path.join(skillsDir, entry);

        // Skip hidden dirs and non-directories
        if (entry.startsWith('.') || !fs.statSync(skillPath).isDirectory()) {
          continue;
        }

        const skill = loadSkillFromFolder(skillPath);
        if (skill) {
          // User skills take precedence over built-in (last one wins)
          this.cache.set(skill.name, skill);
        }
      }
    }

    this.valid = true;
    console.log(`[SkillLoader] loaded ${this.cache.size} skill(s): ${[...this.cache.keys()].join(', ')}`);
    return Array.from(this.cache.values());
  }

  /** Get a skill by exact name */
  getSkillByName(name: string): Skill | undefined {
    if (!this.valid) this.loadAllSkills();
    return this.cache.get(name);
  }

  /** Get all loaded skills */
  getAllSkills(): Skill[] {
    if (!this.valid) this.loadAllSkills();
    return Array.from(this.cache.values());
  }

  /** Get the default skill */
  getDefaultSkill(): Skill | undefined {
    return this.getSkillByName('default');
  }

  /** Check if cache is populated */
  isLoaded(): boolean {
    return this.valid;
  }

  /** Get skills dir path (last one = user-writable directory) */
  getSkillsDir(): string {
    return this.skillsDirs[this.skillsDirs.length - 1];
  }
}
