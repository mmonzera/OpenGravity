import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface SkillMetadata {
  name: string;
  description: string;
  path: string;
  enabled: boolean;
  source?: 'opengravity' | 'opencode' | 'agents' | 'claude' | 'workspace' | 'synced';
  files?: string[];
  content?: string;
}

export interface StarterSkillTemplate {
  name: string;
  description: string;
  instructions: string;
}

const STARTER_SKILLS: StarterSkillTemplate[] = [
  {
    name: 'code-review',
    description:
      'Systematic code review for bugs, edge cases, security risks, and maintainability before merging changes.',
    instructions: `---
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
    description:
      'Design and build polished interactive React or HTML UI artifacts on the Stitch Canvas & Split Preview with lucide-react icons, responsive viewports, and realistic data.',
    instructions: `---
name: ui-artifact-design
description: Design and build polished interactive React or HTML UI artifacts on the Stitch Canvas & Split Preview with lucide-react icons, responsive viewports, and realistic data.
---

# UI Artifact & Stitch Canvas Workflow

1. Clarify the core user workflow and primary visual hierarchy before writing markup.
2. Choose a cohesive palette with strong text contrast, deliberate spacing, and Google Fonts / Tailwind utilities.
3. Wrap self-contained implementations in \`<antArtifact identifier="..." type="application/vnd.ant.react" title="..." viewport="desktop">\` (or \`text/html\`, \`viewport="mobile"\` / \`"tablet"\` / \`"square"\`). You may import icons from \`lucide-react\` and motion/charts from \`framer-motion\` or \`recharts\`.
4. When generating multi-screen flows or 2-3 design options, emit multiple \`<antArtifact>\` blocks with distinct \`identifier\` values so they lay out side-by-side on the Infinite Design Canvas.
5. Ensure interactive controls have clear hover/focus states, realistic sample data, and zero placeholder stubs.
`,
  },
  {
    name: 'stitch-design-canvas',
    description:
      'Generate multi-screen UI flows, responsive device trios, or visual design variations side-by-side on OpenGravity Stitch Canvas.',
    instructions: `---
name: stitch-design-canvas
description: Generate multi-screen UI flows, responsive device trios, or visual design variations side-by-side on OpenGravity Stitch Canvas.
---

# Stitch Design Canvas Studio

1. When exploring a UI direction or multi-step product flow, design 2 to 4 cohesive screens or distinct aesthetic variants.
2. Output each screen/variant as its own \`<antArtifact identifier="screen-slug" type="application/vnd.ant.react" title="Screen Name" viewport="desktop">\` (or \`viewport="mobile"\` for 390px mobile UI) — or invoke \`render_canvas\`.
3. Keep typography, spacing scale, and interactive states consistent across flow screens, or deliberately contrast palettes/layouts when presenting style options.
4. When refining an element from a Point-to-Edit request, reuse the exact same \`identifier\` so the Canvas updates cleanly in place.
`,
  },
  {
    name: 'deep-research-brief',
    description:
      'Conduct multi-angle web and document research, cross-check sources, and produce an executive brief with [n] citations.',
    instructions: `---
name: deep-research-brief
description: Conduct multi-angle web and document research, cross-check sources, and produce an executive brief with [n] citations.
---

# Deep Research Brief

1. Decompose the question into 3-5 sub-questions and create a task checklist if tools are available.
2. Search multiple angles using \`web_search\` and inspect primary sources with \`web_fetch\`.
3. Cross-check claims, note publication dates for time-sensitive metrics, and highlight conflicting evidence.
4. Structure output as: Executive Summary -> Key Findings -> Evidence & Comparison Table -> Risks/Unknowns -> Numbered Sources.
5. Attach inline \`[n]\` citations to every factual claim.
`,
  },
  {
    name: 'bug-root-cause',
    description:
      'Investigate bugs methodically from reproduction and stack trace to verified minimal fix.',
    instructions: `---
name: bug-root-cause
description: Investigate bugs methodically from reproduction and stack trace to verified minimal fix.
---

# Root-Cause Debugging

1. Reproduce the failure or trace the exact failing code path before proposing edits.
2. Inspect caller/callee invariants, state transitions, and recent changes in the affected module.
3. Identify the root cause vs surface symptom.
4. Propose or apply the smallest surgical fix, then verify with build/tests and check regressions.
`,
  },
  {
    name: 'git-commit-pr',
    description:
      'Inspect git status and diff to draft clean conventional commit messages and PR summaries.',
    instructions: `---
name: git-commit-pr
description: Inspect git status and diff to draft clean conventional commit messages and PR summaries.
---

# Git Commit & PR Assistant

1. Inspect \`git status\` and \`git diff\` carefully.
2. Group changes logically and verify no secrets, temporary files, or debug artifacts are staged.
3. Draft a concise Conventional Commit title (\`feat:\`, \`fix:\`, \`refactor:\`, \`docs:\`) plus bulleted Summary and Test Plan.
`,
  },
  {
    name: 'data-sheet-analyst',
    description:
      'Analyze CSV, Excel (XLSX), or SQLite tables to summarize trends, anomalies, and actionable metrics.',
    instructions: `---
name: data-sheet-analyst
description: Analyze CSV, Excel (XLSX), or SQLite tables to summarize trends, anomalies, and actionable metrics.
---

# Data & Spreadsheet Analyst

1. Inspect schema, column types, missing values, and sample rows first.
2. Compute core aggregates (counts, sums, averages, min/max, outliers) and highlight anomalies.
3. Present key insights upfront with a concise Markdown table, and optionally build an interactive dashboard artifact.
`,
  },
];

export class SkillRegistry {
  private skillsDir: string;
  private opencodeSkillsDir: string | null;
  private isCustomTestDir: boolean;

  constructor(customSkillsDir?: string, customOpencodeSkillsDir?: string | null) {
    this.isCustomTestDir = Boolean(customSkillsDir);
    this.skillsDir = customSkillsDir || path.join(os.homedir(), '.opengravity', 'skills');
    if (customOpencodeSkillsDir === null) {
      this.opencodeSkillsDir = null;
    } else if (customOpencodeSkillsDir) {
      this.opencodeSkillsDir = customOpencodeSkillsDir;
    } else if (customSkillsDir) {
      // Isolated test dir provided without explicit OpenCode mirror dir
      this.opencodeSkillsDir = null;
    } else {
      this.opencodeSkillsDir = path.join(os.homedir(), '.config', 'opencode', 'skills');
    }
    this.ensureSeeded();
  }

  getSkillsDir(): string {
    return this.skillsDir;
  }

  getOpencodeSkillsDir(): string | null {
    return this.opencodeSkillsDir;
  }

  getStarterTemplates(): StarterSkillTemplate[] {
    const combined: StarterSkillTemplate[] = [...STARTER_SKILLS];
    const seen = new Set(combined.map((s) => s.name.toLowerCase()));
    const bundledDir = this.resolveBundledSkillsDir();
    if (bundledDir) {
      for (const [, item] of this.scanDir(bundledDir).entries()) {
        const lower = item.parsed.name.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        combined.push({
          name: item.parsed.name,
          description: item.parsed.description,
          instructions: item.parsed.body,
        });
      }
    }
    return combined;
  }

  private resolveBundledSkillsDir(): string | null {
    const candidates = [
      path.join(__dirname, '..', 'bundled-skills'),
      process.resourcesPath ? path.join(process.resourcesPath, 'app.asar', 'bundled-skills') : '',
      process.resourcesPath ? path.join(process.resourcesPath, 'bundled-skills') : '',
    ].filter(Boolean);

    for (const dir of candidates) {
      try {
        if (fs.existsSync(dir)) return dir;
      } catch {
        // Ignore probe errors on inaccessible candidate paths
      }
    }
    return null;
  }

  private copyDirContentsRecursive(srcDir: string, destDir: string): void {
    fs.mkdirSync(destDir, { recursive: true });
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(srcDir, entry.name);
      const destPath = path.join(destDir, entry.name);
      if (this.isDirectoryOrSymlink(srcDir, entry)) {
        this.copyDirContentsRecursive(srcPath, destPath);
      } else if (entry.isFile()) {
        const buf = fs.readFileSync(srcPath);
        const existing = fs.existsSync(destPath) ? fs.readFileSync(destPath) : null;
        if (!existing || !existing.equals(buf)) {
          fs.writeFileSync(destPath, buf);
        }
      }
    }
  }

  private ensureSeeded() {
    if (!fs.existsSync(this.skillsDir)) {
      fs.mkdirSync(this.skillsDir, { recursive: true });
      for (const s of STARTER_SKILLS.slice(0, 2)) {
        const dir = path.join(this.skillsDir, s.name);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'SKILL.md'), s.instructions, 'utf-8');
      }
    }

    const markerPath = path.join(this.skillsDir, '.seeded-defaults.json');
    const seededSet = new Set<string>();
    try {
      if (fs.existsSync(markerPath)) {
        const parsed = JSON.parse(fs.readFileSync(markerPath, 'utf-8'));
        if (Array.isArray(parsed?.seeded)) {
          for (const item of parsed.seeded) {
            if (typeof item === 'string' && item.trim()) {
              seededSet.add(item.trim().toLowerCase());
            }
          }
        }
      }
    } catch {
      // Treat unreadable marker as empty so missing defaults can be seeded cleanly
    }

    const bundledDir = this.resolveBundledSkillsDir();
    if (!bundledDir) return;

    let changed = false;
    try {
      const entries = fs.readdirSync(bundledDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!this.isDirectoryOrSymlink(bundledDir, entry)) continue;
        const slug = entry.name;
        const slugKey = slug.toLowerCase();
        if (seededSet.has(slugKey)) continue;

        const srcSkillDir = path.join(bundledDir, slug);
        if (!fs.existsSync(path.join(srcSkillDir, 'SKILL.md'))) continue;

        const targetDir = path.join(this.skillsDir, slug);
        if (!fs.existsSync(targetDir)) {
          this.copyDirContentsRecursive(srcSkillDir, targetDir);
        }
        seededSet.add(slugKey);
        changed = true;
      }

      if (changed) {
        fs.writeFileSync(
          markerPath,
          JSON.stringify({ seeded: Array.from(seededSet).sort() }, null, 2),
          'utf-8'
        );
      }
    } catch (err) {
      console.warn('Failed seeding bundled default skills:', err);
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
    let name = fallbackName;
    let description = '';
    let activeMultilineKey: 'name' | 'description' | null = null;
    const descLines: string[] = [];

    for (const line of fm.split(/\r?\n/)) {
      if (activeMultilineKey === 'description' && /^\s+\S/.test(line)) {
        descLines.push(line.trim());
        continue;
      }
      if (/^\s*$/.test(line) && activeMultilineKey === 'description') {
        continue;
      }

      const m = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (!m) {
        activeMultilineKey = null;
        continue;
      }

      const key = m[1].toLowerCase();
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }

      if (key === 'name') {
        activeMultilineKey = null;
        if (val) name = val;
      } else if (key === 'description') {
        if (!val || val === '>' || val === '>-' || val === '|' || val === '|-') {
          activeMultilineKey = 'description';
          descLines.length = 0;
        } else {
          descLines.length = 0;
          descLines.push(val);
          activeMultilineKey = 'description';
        }
      } else {
        activeMultilineKey = null;
      }
    }

    if (descLines.length > 0) {
      description = descLines.join(' ').replace(/\s+/g, ' ').trim();
    }

    return {
      name,
      description: description || fallbackName,
      body: trimmed,
    };
  }

  private isDirectoryOrSymlink(parentDir: string, entry: fs.Dirent): boolean {
    if (entry.isDirectory()) return true;
    if (entry.isSymbolicLink()) {
      try {
        return fs.statSync(path.join(parentDir, entry.name)).isDirectory();
      } catch {
        return false;
      }
    }
    return false;
  }

  private scanDir(dirPath: string): Map<string, { slug: string; parsed: { name: string; description: string; body: string }; skillFile: string; files: string[] }> {
    const found = new Map<string, { slug: string; parsed: { name: string; description: string; body: string }; skillFile: string; files: string[] }>();
    if (!dirPath || !fs.existsSync(dirPath)) return found;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!this.isDirectoryOrSymlink(dirPath, entry)) continue;
      const skillDir = path.join(dirPath, entry.name);
      const skillFile = path.join(skillDir, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;
      try {
        const raw = fs.readFileSync(skillFile, 'utf-8');
        const parsed = this.parseFrontmatter(raw, entry.name);
        const files = fs.readdirSync(skillDir, { withFileTypes: true }).map((f) => f.name);
        found.set(parsed.name.toLowerCase(), { slug: entry.name, parsed, skillFile, files });
      } catch (err) {
        console.error(`Failed reading skill ${entry.name}:`, err);
      }
    }
    return found;
  }

  private getDiscoveryRoots(
    workspacePaths: string[] = []
  ): Array<{ dir: string; source: 'opencode' | 'agents' | 'claude' | 'workspace' }> {
    if (this.isCustomTestDir) return [];
    const home = os.homedir();
    const roots: Array<{ dir: string; source: 'opencode' | 'agents' | 'claude' | 'workspace' }> = [];
    const seenDirs = new Set<string>([path.resolve(this.skillsDir).toLowerCase()]);
    if (this.opencodeSkillsDir) {
      seenDirs.add(path.resolve(this.opencodeSkillsDir).toLowerCase());
    }

    const pushRoot = (dir: string, source: 'opencode' | 'agents' | 'claude' | 'workspace') => {
      if (!dir) return;
      const resolved = path.resolve(dir).toLowerCase();
      if (seenDirs.has(resolved)) return;
      seenDirs.add(resolved);
      roots.push({ dir, source });
    };

    for (const ws of workspacePaths) {
      const trimmed = String(ws || '').trim();
      if (!trimmed) continue;
      pushRoot(path.join(trimmed, '.opengravity', 'skills'), 'workspace');
      pushRoot(path.join(trimmed, '.agents', 'skills'), 'workspace');
      pushRoot(path.join(trimmed, '.opencode', 'skills'), 'workspace');
      pushRoot(path.join(trimmed, '.claude', 'skills'), 'workspace');
    }

    pushRoot(path.join(home, '.opencode', 'skills'), 'opencode');
    pushRoot(path.join(home, '.agents', 'skills'), 'agents');
    pushRoot(path.join(home, '.claude', 'skills'), 'claude');

    return roots;
  }

  /**
   * Sync enabled skills into OpenCode CLI's ~/.config/opencode/skills directory
   * and remove disabled mirrors from it without deleting OpenGravity's copy.
   */
  syncWithOpencodeCli(disabledSkills: string[] = []): void {
    if (!this.opencodeSkillsDir) return;
    try {
      const disabledSet = new Set(disabledSkills.map((s) => s.toLowerCase()));
      const ogSkills = this.scanDir(this.skillsDir);
      fs.mkdirSync(this.opencodeSkillsDir, { recursive: true });

      for (const [key, item] of ogSkills.entries()) {
        const mirrorDir = path.join(this.opencodeSkillsDir, item.slug);
        if (disabledSet.has(key) || disabledSet.has(item.parsed.name.toLowerCase())) {
          if (fs.existsSync(mirrorDir)) {
            fs.rmSync(mirrorDir, { recursive: true, force: true });
          }
          continue;
        }
        const srcSkillDir = path.join(this.skillsDir, item.slug);
        this.copyDirContentsRecursive(srcSkillDir, mirrorDir);
      }
    } catch (err) {
      console.warn('Skill sync to OpenCode CLI dir failed:', err);
    }
  }

  listSkills(disabledSkills: string[] = [], workspacePaths: string[] = []): SkillMetadata[] {
    const disabledSet = new Set(disabledSkills.map((s) => s.toLowerCase()));
    const ogSkills = this.scanDir(this.skillsDir);
    const ocSkills = this.opencodeSkillsDir ? this.scanDir(this.opencodeSkillsDir) : new Map();

    const merged = new Map<string, SkillMetadata>();

    for (const [key, item] of ogSkills.entries()) {
      const isEnabled = !disabledSet.has(key) && !disabledSet.has(item.parsed.name.toLowerCase());
      merged.set(key, {
        name: item.parsed.name,
        description: item.parsed.description.slice(0, 220),
        path: item.skillFile,
        enabled: isEnabled,
        source: this.opencodeSkillsDir && ocSkills.has(key) ? 'synced' : 'opengravity',
        files: item.files,
        content: item.parsed.body,
      });
    }

    // Priority order after ~/.opengravity/skills:
    // workspace skills -> ~/.config/opencode/skills -> ~/.opencode/skills -> ~/.agents/skills -> ~/.claude/skills
    const externalRoots = this.getDiscoveryRoots(workspacePaths);
    const workspaceRoots = externalRoots.filter((r) => r.source === 'workspace');
    const globalExternalRoots = externalRoots.filter((r) => r.source !== 'workspace');

    const appendScanned = (
      scanned: Map<string, { slug: string; parsed: { name: string; description: string; body: string }; skillFile: string; files: string[] }>,
      source: 'opencode' | 'agents' | 'claude' | 'workspace'
    ) => {
      for (const [key, item] of scanned.entries()) {
        if (merged.has(key)) continue;
        const isEnabled = !disabledSet.has(key) && !disabledSet.has(item.parsed.name.toLowerCase());
        merged.set(key, {
          name: item.parsed.name,
          description: item.parsed.description.slice(0, 220),
          path: item.skillFile,
          enabled: isEnabled,
          source,
          files: item.files,
          content: item.parsed.body,
        });
      }
    };

    for (const root of workspaceRoots) {
      appendScanned(this.scanDir(root.dir), root.source);
    }

    // Also expose any standalone skills placed directly in ~/.config/opencode/skills
    appendScanned(ocSkills, 'opencode');

    for (const root of globalExternalRoots) {
      appendScanned(this.scanDir(root.dir), root.source);
    }

    return Array.from(merged.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  loadSkill(
    name: string,
    disabledSkills: string[] = [],
    workspacePaths: string[] = []
  ): { found: boolean; enabled: boolean; name: string; content: string; files: string[] } {
    const target = name.trim().toLowerCase();
    const all = this.listSkills(disabledSkills, workspacePaths);
    const found =
      all.find((s) => s.name.toLowerCase() === target) ||
      all.find((s) => path.basename(path.dirname(s.path)).toLowerCase() === target);
    if (!found) {
      return {
        found: false,
        enabled: false,
        name: name.trim(),
        content: `Skill "${name.trim()}" not found.`,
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

  saveSkill(payload: { name: string; description: string; instructions: string }, disabledSkills: string[] = []): SkillMetadata {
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

    this.syncWithOpencodeCli(disabledSkills);

    return {
      name: slug,
      description: desc,
      path: skillPath,
      enabled: true,
      source: this.opencodeSkillsDir ? 'synced' : 'opengravity',
      files: ['SKILL.md'],
      content: fullContent,
    };
  }

  deleteSkill(name: string, workspacePaths: string[] = []): boolean {
    const target = name.trim().toLowerCase();
    const all = this.listSkills([], workspacePaths);
    const match =
      all.find((s) => s.name.toLowerCase() === target) ||
      all.find((s) => path.basename(path.dirname(s.path)).toLowerCase() === target);
    if (!match) return false;
    if (path.basename(match.path).toLowerCase() !== 'skill.md') return false;
    const dir = path.dirname(match.path);
    const slug = path.basename(dir);

    const allowedRoots = new Set<string>([path.resolve(this.skillsDir).toLowerCase()]);
    if (this.opencodeSkillsDir) {
      allowedRoots.add(path.resolve(this.opencodeSkillsDir).toLowerCase());
    }
    for (const root of this.getDiscoveryRoots(workspacePaths)) {
      allowedRoots.add(path.resolve(root.dir).toLowerCase());
    }

    const parentResolved = path.resolve(path.dirname(dir)).toLowerCase();
    if (allowedRoots.has(parentResolved) && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    if (this.opencodeSkillsDir) {
      const ocDir = path.resolve(this.opencodeSkillsDir, slug);
      if (ocDir.startsWith(path.resolve(this.opencodeSkillsDir)) && fs.existsSync(ocDir)) {
        fs.rmSync(ocDir, { recursive: true, force: true });
      }
    }
    return true;
  }
}
