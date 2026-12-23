import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, 'node_modules/typescript'));

const cache = new Map();

/**
 * In-memory TypeScript loader for plain Node test scripts.
 * Supports `@/...` path aliases and extensionless `.ts` / `.tsx` imports
 * without changing tsconfig.json or package.json.
 */
export function loadTsModule(relOrAbs, mocks = {}) {
  const full = path.isAbsolute(relOrAbs) ? relOrAbs : path.join(ROOT, relOrAbs);
  const candidates = [full, `${full}.ts`, `${full}.tsx`, path.join(full, 'index.ts')];
  const resolved = candidates.find((c) => fs.existsSync(c));
  if (!resolved) throw new Error(`Cannot resolve TS module: ${relOrAbs}`);
  if (Object.keys(mocks).length === 0 && cache.has(resolved)) {
    return cache.get(resolved).exports;
  }

  const src = fs.readFileSync(resolved, 'utf8');
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: resolved.endsWith('.tsx') ? ts.JsxEmit.React : ts.JsxEmit.None,
    },
    fileName: resolved,
  });

  const mod = { exports: {} };
  if (Object.keys(mocks).length === 0) cache.set(resolved, mod);

  const localRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mocks, spec)) return mocks[spec];
    if (spec.startsWith('@/')) {
      return loadTsModule(path.join(ROOT, 'src', spec.slice(2)));
    }
    if (spec.startsWith('.')) {
      return loadTsModule(path.resolve(path.dirname(resolved), spec));
    }
    return require(spec);
  };

  vm.runInThisContext(
    `(function(require, module, exports, __filename, __dirname) { ${outputText} \n})`,
    { filename: resolved },
  )(localRequire, mod, mod.exports, resolved, path.dirname(resolved));

  return mod.exports;
}
