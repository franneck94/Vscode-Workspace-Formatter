const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { collectFiles, toPosix } = require('../out/src/utils/fileUtils');

const root = fs.mkdtempSync(path.join(os.tmpdir(), '.formatter-'));

function write(file, content = '') {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
}

function collect(start = '', include = ['*'], exclude = []) {
  return collectFiles(path.join(root, start), root, include, exclude)
    .map((file) => toPosix(path.relative(root, file)))
    .filter((file) => !file.endsWith('.gitignore'))
    .sort();
}

const all = [
  'a.c',
  'node_modules/x/i.js',
  'out/o.js',
  'src/b.min.js',
  'src/deep/c.c',
  'src/deep/x.log',
  'src/out/p.js',
];

try {
  all.forEach((file) => write(file));
  assert.deepStrictEqual(collect(), all);

  assert.deepStrictEqual(collect('', ['*'], ['**/node_modules', '**/*.js']), [
    'a.c',
    'src/deep/c.c',
    'src/deep/x.log',
  ]);
  assert.deepStrictEqual(collect('src', ['*.c'], ['**/build']), [
    'src/deep/c.c',
  ]);
  assert.deepStrictEqual(collect('a.c'), ['a.c']);
  assert.deepStrictEqual(collect('out', ['*'], ['out']), []);

  write('.gitignore', '*.log\r\n/out\r\nnode_modules/\r\n');
  assert.deepStrictEqual(collect(), [
    'a.c',
    'src/b.min.js',
    'src/deep/c.c',
    'src/out/p.js',
  ]);
  assert.deepStrictEqual(collect('out'), []);
  assert.strictEqual(
    collectFiles(root, root, [], [], false).length,
    all.length + 1, // plus .gitignore
  );

  write('.gitignore', '*\n!*/\n!*.c\n');
  assert.deepStrictEqual(collect(), ['a.c', 'src/deep/c.c']);

  write('src/.gitignore', '!*.log\n');
  assert.deepStrictEqual(collect('src/deep'), [
    'src/deep/c.c',
    'src/deep/x.log',
  ]);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

console.log('fileUtils tests passed');
