// ============================================================
// Skills System — Public API
// ============================================================

export { SkillManager, getSkillManager, type SkillContext } from './skill-manager';
export { SkillLoader } from './skill-loader';
export { SkillMatcher } from './skill-matcher';
export { PromptBuilder } from './prompt-builder';
export { ToolAccessManager, GLOBAL_DEFAULT_TOOLS } from './tool-access';

export type {
  Skill,
  SkillConfig,
  SkillContext,
  BuiltPrompt,
  ToolAccess,
  ToolPermissions,
  MatchResult,
  TriggerRule,
  PromptSections,
} from './types';
