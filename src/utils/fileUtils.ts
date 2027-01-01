import * as fs from 'fs';
import ignore from 'ignore';
import * as minimatch from 'minimatch';
import * as path from 'path';

type Rules = { dir: string; matcher: ReturnType<typeof ignore> };

export function toPosix(text: string) {
  return text.replace(/\\/g, '/');
}

// Patterns without "/" match the name, all others the workspace relative path
export function matchesAny(relativePath: string, patterns: string[]) {
  const name = path.posix.basename(relativePath);

  return patterns.some((pattern) => {
    const glob = pattern.replace(/^(\.?\/)+|\/+$/g, '');
    const target = glob.includes('/') ? relativePath : name;
    return minimatch(target, glob, { dot: true });
  });
}

function readGitignore(dir: string): Rules[] {
  try {
    const content = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
    return [{ dir, matcher: ignore().add(content) }];
  } catch {
    return [];
  }
}

// Rules are ordered from the root downwards, so the deepest match wins
function isGitignored(target: string, isDirectory: boolean, rules: Rules[]) {
  let ignored = false;

  for (const { dir, matcher } of rules) {
    const relativePath = toPosix(path.relative(dir, target));
    const result = matcher.test(isDirectory ? `${relativePath}/` : relativePath);
    if (result.ignored) ignored = true;
    if (result.unignored) ignored = false;
  }

  return ignored;
}

// Collect all files to format at or below "start", which is inside "root"
export function collectFiles(
  start: string,
  root: string,
  includePattern: string[],
  excludePattern: string[],
  useGitignore = true,
) {
  const files: string[] = [];
  const relative = (target: string) => toPosix(path.relative(root, target));
  const gitignoreOf = (dir: string) => (useGitignore ? readGitignore(dir) : []);

  const isSkipped = (target: string, isDirectory: boolean, rules: Rules[]) => {
    const relativePath = relative(target);
    if (matchesAny(relativePath, excludePattern)) return true;
    if (isGitignored(target, isDirectory, rules)) return true;
    return (
      !isDirectory &&
      includePattern.length > 0 &&
      !matchesAny(relativePath, includePattern)
    );
  };

  const walk = (dir: string, parentRules: Rules[]) => {
    const rules = [...parentRules, ...gitignoreOf(dir)];
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const target = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!isSkipped(target, true, rules)) walk(target, rules);
      } else if (entry.isFile() && !isSkipped(target, false, rules)) {
        files.push(target);
      }
    }
  };

  // Apply excludes and .gitignore files on the way from the root to "start"
  const isDirectory = fs.statSync(start).isDirectory();
  const segments = relative(start).split('/').filter(Boolean);
  let current = root;
  let rules: Rules[] = [];

  for (const [i, segment] of segments.entries()) {
    rules = [...rules, ...gitignoreOf(current)];
    current = path.join(current, segment);
    const isLast = i === segments.length - 1;
    if (isSkipped(current, !isLast || isDirectory, rules)) return files;
  }

  if (isDirectory) walk(current, rules);
  else files.push(current);

  return files;
}
