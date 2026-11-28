import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface SkillMetadata {
  name: string;
  description: string;
  path: string;
  enabled: boolean;
  files?: string[];
  content?: string;
}

const STARTER_SKILLS: Array<{ name: string; content: string }> = [
  {
    name: 'code-review',
    content: `---
name: code-review
description: Systematic code review for bugs, edge cases, security risks, and maintainability before merging changes.
---

# Code Review Workflow

1. Identify all changed files and understand the intended behavior first.
2. Check correctness and edge cases: null/undefined paths, race conditions, error handling, and boundary conditions.
3. Check security: injection risks, path traversal, unvalidated external input, leaked credentials.
4. Check maintainability: duplicated logic, unclear naming, overly nested control flow.
5. Output findings ordered by severity (**Critical**, **Major**, **Minor**) with exact file paths, line references, and minimal concrete fixes.
`,
  },
  {
    name: 'ui-artifact-design',
    content: `---
name: ui-artifact-design
description: Design and build polished interactive React or HTML UI artifacts with clean typography, spacing, and responsiveness.
---

# UI Artifact Design Workflow

1. Clarify the core user workflow and primary visual hierarchy before writing markup.
2. Choose a cohesive palette with strong text contrast and deliberate spacing.
3. Wrap the complete self-contained implementation inside an \`<antArtifact>\` tag (\`application/vnd.ant.react\` or \`text/html\`).
4. Ensure interactive controls have clear hover/focus states, realistic sample data, and zero placeholder stubs.
`,
  },
];

export class SkillRegistry {
  private skillsDir: string;

  constructor(customSkillsDir?: string) {
    this.skillsDir = customSkillsDir || path.join(os.homedir(), '.opengravity', 'skills');
    this.ensureSeeded();
  }

  getSkillsDir(): string {
    return this.skillsDir;
  }

  private ensureSeeded() {
    if (!fs.existsSync(this.skillsDir)) {
      fs.mkdirSync(this.skillsDir, { recursive: true });
      for (const s of STARTER_SKILLS) {
        const dir = path.join(this.skillsDir, s.name);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'SKILL.md'), s.content, 'utf-8');
      }
    }
  }

  private parseFrontmatter(raw: string, fallbackName: string): {
    name: string;
    description: string;
    body: string;
  } {
    const trimmed = raw.replace(/^\uFEFF/, '');
    const match = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!match) {
      return {
        name: fallbackName,
        description: trimmed.split(/\r?\n/).find((l) => l.trim())?.slice(0, 180) || fallbackName,
        body: trimmed,
      };
    }

    const fm = match[1];
    const body = match[2];
    let name = fallbackName;
    let description = '';

    for (const line of fm.split(/\r?\n/)) {
      const m = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const key = m[1].toLowerCase();
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key === 'name' && val) name = val;
      if (key === 'description' && val) description = val;
    }

    return {
      name,
      description: description || fallbackName,
      body: trimmed,
    };
  }

  listSkills(disabledSkills: string[] = []): SkillMetadata[] {
    if (!fs.existsSync(this.skillsDir)) return [];
    const disabledSet = new Set(disabledSkills);
    const entries = fs.readdirSync(this.skillsDir, { withFileTypes: true });
    const skills: SkillMetadata[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillDir = path.join(this.skillsDir, entry.name);
      const skillFile = path.join(skillDir, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;

      try {
        const raw = fs.readFileSync(skillFile, 'utf-8');
        const parsed = this.parseFrontmatter(raw, entry.name);
        const files = fs
          .readdirSync(skillDir, { withFileTypes: true })
          .map((f) => f.name);
        skills.push({
          name: parsed.name,
          description: parsed.description.slice(0, 220),
          path: skillFile,
          enabled: !disabledSet.has(parsed.name),
          files,
        });
      } catch (err) {
        console.error(`Failed reading skill ${entry.name}:`, err);
      }
    }

    return skills.sort((a, b) => a.name.localeCompare(b.name));
  }

  loadSkill(
    name: string,
    disabledSkills: string[] = []
  ): { found: boolean; enabled: boolean; name: string; content: string; files: string[] } {
    const target = name.trim();
    const all = this.listSkills(disabledSkills);
    const found = all.find(
      (s) => s.name.toLowerCase() === target.toLowerCase()
    );
    if (!found) {
      return {
        found: false,
        enabled: false,
        name: target,
        content: `Skill "${target}" not found.`,
        files: [],
      };
    }
    if (!found.enabled) {
      return {
        found: true,
        enabled: false,
        name: found.name,
        content: `Skill "${found.name}" is currently disabled by the user.`,
        files: [],
      };
    }
    const content = fs.readFileSync(found.path, 'utf-8');
    return {
      found: true,
      enabled: true,
      name: found.name,
      content,
      files: found.files || [],
    };
  }

  saveSkill(payload: { name: string; description: string; instructions: string }): SkillMetadata {
    const slug = payload.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) {
      throw new Error('Skill name must contain letters or numbers.');
    }
    const dir = path.resolve(this.skillsDir, slug);
    if (!dir.startsWith(path.resolve(this.skillsDir))) {
      throw new Error('Invalid skill directory path.');
    }
    fs.mkdirSync(dir, { recursive: true });
    const desc = (payload.description || slug).replace(/\r?\n/g, ' ').slice(0, 200);
    const body = payload.instructions.trim();
    const fullContent = body.startsWith('---')
      ? body
      : `---\nname: ${slug}\ndescription: ${desc}\n---\n\n${body}\n`;
    const skillPath = path.join(dir, 'SKILL.md');
    fs.writeFileSync(skillPath, fullContent, 'utf-8');

    return {
      name: slug,
      description: desc,
      path: skillPath,
      enabled: true,
      files: ['SKILL.md'],
    };
  }

  deleteSkill(name: string): boolean {
    const all = this.listSkills([]);
    const match = all.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
    if (!match) return false;
    const dir = path.dirname(match.path);
    if (!path.resolve(dir).startsWith(path.resolve(this.skillsDir))) {
      throw new Error('Refusing to delete outside skills directory.');
    }
    fs.rmSync(dir, { recursive: true, force: true });
    return true;
  }
}
