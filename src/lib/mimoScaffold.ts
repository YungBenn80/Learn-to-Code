import { deterministicShuffle } from '../data/lessons/helpers';
import type {
  AssembleStep,
  CourseId,
  FillStep,
  Lesson,
  LessonStep,
  SpotStep,
  TeachStep,
} from '../types/course';

/**
 * Domain-aware distractor pools used to turn raw text-input fill-in blanks
 * into Mimo-style tap-to-fill code chips (learners can still type if they prefer).
 */
const EXACT_DISTRACTORS: Record<string, string[]> = {
  // Python
  print: ['show', 'echo', 'input', 'write'],
  def: ['function', 'fn', 'func', 'var'],
  return: ['print', 'yield', 'output', 'break'],
  for: ['while', 'loop', 'each', 'repeat'],
  while: ['for', 'if', 'until', 'loop'],
  if: ['when', 'where', 'for', 'elif'],
  elif: ['else if', 'elseif', 'when', 'or'],
  else: ['otherwise', 'elif', 'default', 'then'],
  and: ['or', 'not', '&&', 'with'],
  or: ['and', 'not', '||', 'xor'],
  not: ['and', 'or', '!', 'no'],
  in: ['of', 'on', 'at', 'from'],
  import: ['include', 'require', 'from', 'load'],
  from: ['import', 'require', 'with', 'in'],
  class: ['struct', 'def', 'type', 'object'],
  except: ['catch', 'rescue', 'error', 'finally'],
  try: ['catch', 'check', 'guard', 'run'],
  append: ['push', 'add', 'insert', 'extend'],
  get: ['find', 'fetch', 'read', 'lookup'],
  strip: ['trim', 'clean', 'cut', 'slice'],
  lower: ['downcase', 'small', 'toLowerCase', 'case'],
  split: ['slice', 'cut', 'break', 'join'],
  join: ['merge', 'concat', 'split', 'combine'],
  len: ['length', 'size', 'count', 'total'],
  range: ['span', 'slice', 'seq', 'count'],
  sorted: ['sort', 'order', 'rank', 'arrange'],
  __init__: ['constructor', 'init', 'setup', 'new'],
  assertEqual: ['expectEqual', 'checkSame', 'assertTrue', 'verify'],
  r: ['w', 'a', 'x'],
  w: ['r', 'a', 'x'],
  f: ['s', 'r', '$'],
  '%d': ['%D', '%j', 'dd'],
  '-r': ['-f', '-i', '--save'],
  '=': ['==', ':', '->'],
  '==': ['=', '===', '!='],
  '!=': ['==', '<>', '!=='],
  '>=': ['>', '==', '<='],
  '<=': ['<', '==', '>='],

  // JavaScript / TypeScript / React
  const: ['var', 'def', 'val', 'static'],
  let: ['const', 'def', 'dim', 'mut'],
  function: ['def', 'fn', 'method', 'func'],
  '=>': ['->', ':', '=='],
  '===': ['==', '=', '!=='],
  '!==': ['!=', '===', '=='],
  async: ['await', 'defer', 'sync', 'promise'],
  await: ['async', 'yield', 'wait', 'then'],
  fetch: ['get', 'request', 'axios', 'load'],
  json: ['text', 'parse', 'body', 'data'],
  map: ['filter', 'forEach', 'reduce', 'find'],
  filter: ['map', 'find', 'reduce', 'every'],
  reduce: ['map', 'filter', 'fold', 'sum'],
  push: ['append', 'add', 'shift', 'unshift'],
  length: ['len', 'size', 'count', 'total'],
  querySelector: ['getElement', 'findNode', 'selectOne', 'queryAll'],
  addEventListener: ['onEvent', 'bindEvent', 'attachListener', 'listen'],
  preventDefault: ['stopEvent', 'cancelDefault', 'blockSubmit', 'halt'],
  localStorage: ['sessionCache', 'browserDB', 'windowStore', 'cookieStore'],
  'JSON.parse': ['JSON.stringify', 'JSON.decode', 'JSON.read'],
  'JSON.stringify': ['JSON.parse', 'JSON.encode', 'JSON.text'],
  useState: ['useEffect', 'useRef', 'useMemo', 'useContext'],
  useEffect: ['useState', 'useMemo', 'useRef', 'useCallback'],
  useRef: ['useState', 'useEffect', 'useMemo', 'useId'],
  useMemo: ['useEffect', 'useState', 'useRef', 'useCallback'],
  useContext: ['useState', 'useReducer', 'useStore', 'useProvider'],
  key: ['id', 'index', 'name', 'ref'],
  onClick: ['onclick', 'onPress', 'onTap', 'onTrigger'],
  onChange: ['onInput', 'onUpdate', 'onEdit', 'onType'],
  className: ['class', 'styleName', 'cssClass', 'cls'],
  props: ['state', 'attrs', 'params', 'args'],
  export: ['module', 'public', 'expose', 'share'],
  default: ['main', 'index', 'primary', 'base'],
  catch: ['except', 'rescue', 'handle', 'trap'],
  throw: ['raise', 'error', 'emit', 'reject'],
  finally: ['always', 'after', 'cleanup', 'end'],
  typeof: ['instanceof', 'type', 'kindof', 'classof'],
  '...': ['**', '::', '=>'],
  '??': ['||', '&&', '?:'],
  '?.': ['..', '::', '!.'],
  interface: ['class', 'struct', 'schema', 'model'],

  // HTML / CSS
  href: ['src', 'link', 'url', 'to'],
  src: ['href', 'url', 'path', 'file'],
  alt: ['title', 'label', 'caption', 'text'],
  flex: ['block', 'inline', 'float', 'table'],
  grid: ['flex', 'block', 'columns', 'matrix'],
  gap: ['margin', 'padding', 'space', 'gutter'],
  'grid-template-columns': ['grid-columns', 'flex-columns', 'column-layout'],
  'justify-content': ['align-items', 'text-align', 'place-self'],
  'align-items': ['justify-content', 'vertical-align', 'align-text'],
  'border-radius': ['corner-radius', 'round-border', 'radius'],
  '@media': ['@screen', '@query', '@responsive', '@viewport'],
  ':hover': [':focus', ':active', ':visited', ':checked'],
  '1fr': ['100%', '1px', '1em', 'auto'],
  rem: ['px', 'vh', 'pt'],
  label: ['span', 'caption', 'title', 'legend'],
  nav: ['menu', 'header', 'links', 'bar'],
  main: ['body', 'content', 'wrapper', 'page'],
  button: ['click', 'btn', 'action', 'input'],
  submit: ['send', 'post', 'action', 'click'],
  required: ['mandatory', 'needed', 'validate', 'strict'],
  placeholder: ['hint', 'default', 'label', 'preview'],

  // Git / Terminal / DevTools
  status: ['state', 'check', 'info', 'diff'],
  commit: ['save', 'push', 'stage', 'snapshot'],
  add: ['stage', 'track', 'commit', 'push'],
  pull: ['push', 'fetch', 'download', 'sync'],
  checkout: ['switch-to', 'jump', 'open', 'move'],
  branch: ['fork', 'split', 'copy', 'tag'],
  merge: ['join', 'combine', 'attach', 'pull'],
  clone: ['copy', 'download', 'init', 'fork'],
  init: ['start', 'create', 'new', 'setup'],
  log: ['history', 'list', 'show', 'commits'],
  diff: ['compare', 'changes', 'patch', 'status'],
  cd: ['ls', 'pwd', 'mv', 'mkdir'],
  ls: ['cd', 'pwd', 'cat', 'rm'],
  pwd: ['cwd', 'ls', 'cd', 'dir'],
  mkdir: ['touch', 'mkfile', 'newdir', 'cd'],
  rm: ['del', 'erase', 'mv', 'cp'],
  grep: ['find', 'search', 'scan', 'match'],
  '-m': ['-a', '-b', '-f', '-p'],
  '-b': ['-m', '-c', '-n', '-d'],
  npm: ['node', 'git', 'pip', 'npx'],
  install: ['add', 'get', 'setup', 'load'],
  '.gitignore': ['.gitkeep', '.env', 'git.ignore', '.ignore'],

  // Backend / SQL / HTTP / Security
  SELECT: ['FETCH', 'GET', 'FIND', 'READ'],
  WHERE: ['WHEN', 'FILTER', 'HAVING', 'IF'],
  FROM: ['IN', 'TABLE', 'OF', 'INTO'],
  INSERT: ['ADD', 'CREATE', 'PUT', 'APPEND'],
  UPDATE: ['MODIFY', 'EDIT', 'CHANGE', 'PATCH'],
  DELETE: ['REMOVE', 'DROP', 'CLEAR', 'ERASE'],
  JOIN: ['MERGE', 'LINK', 'CONNECT', 'UNION'],
  'ORDER BY': ['SORT BY', 'GROUP BY', 'RANK BY'],
  'GROUP BY': ['ORDER BY', 'SPLIT BY', 'BUCKET BY'],
  LIMIT: ['TOP', 'MAX', 'TAKE', 'COUNT'],
  GET: ['POST', 'PUT', 'DELETE'],
  POST: ['GET', 'PUT', 'DELETE'],
  PUT: ['POST', 'GET', 'DELETE'],
  PATCH: ['PUT', 'POST', 'GET'],
  '200': ['201', '404', '500'],
  '201': ['200', '204', '400'],
  '400': ['401', '404', '500'],
  '401': ['403', '404', '400'],
  '403': ['401', '404', '500'],
  '404': ['400', '401', '500'],
  '500': ['404', '400', '503'],
  'process.env': ['window.env', 'os.config', 'app.secrets'],
  Authorization: ['Authentication', 'Api-Secret', 'X-User'],
  Bearer: ['Token', 'Basic', 'Key'],
  bcrypt: ['md5', 'base64', 'sha1'],
  'res.json': ['res.sendText', 'res.body', 'res.html'],
  'res.status': ['res.code', 'res.http', 'res.state'],
  'req.params': ['req.query', 'req.body', 'req.headers'],
  'req.body': ['req.params', 'req.query', 'req.headers'],
  'req.query': ['req.params', 'req.body', 'req.path'],

  // Mobile / React Native
  View: ['div', 'Box', 'Section', 'Panel'],
  Text: ['span', 'Label', 'Paragraph', 'String'],
  Pressable: ['button', 'Clickable', 'TapArea', 'TouchDiv'],
  onPress: ['onClick', 'onTap', 'onTouch', 'onSubmit'],
  FlatList: ['ScrollMap', 'ListView', 'ArrayList', 'GridList'],
  SafeAreaView: ['StatusBarView', 'ScreenBox', 'InsetView', 'FrameView'],
  StyleSheet: ['CSSRules', 'ThemeSheet', 'StyleMap', 'Styles'],

  // AI Engineering
  system: ['admin', 'root', 'developer', 'config'],
  temperature: ['randomness', 'creativity', 'heat', 'top_n'],
  JSON: ['CSV', 'HTML', 'YAML'],
  embedding: ['token', 'prompt', 'weight', 'chunk'],
  RAG: ['SQL', 'DOM', 'JWT'],
  stream: ['batch', 'sync', 'poll', 'wait'],
  tools: ['plugins', 'hooks', 'routes', 'macros'],
};

const COURSE_FALLBACK_POOL: Record<CourseId, string[]> = {
  python: ['def', 'return', 'for', 'if', 'in', 'None', 'len', 'True'],
  devtools: ['status', 'commit', 'push', 'pull', 'branch', 'add', 'diff', 'log'],
  web: ['flex', 'grid', 'gap', 'href', 'src', 'alt', 'nav', 'main'],
  js: ['const', 'let', 'async', 'await', 'map', 'filter', 'return', 'fetch'],
  react: ['useState', 'useEffect', 'props', 'key', 'onClick', 'className', 'return'],
  backend: ['GET', 'POST', 'SELECT', 'WHERE', '404', '201', 'res.json', 'async'],
  mobile: ['View', 'Text', 'Pressable', 'onPress', 'FlatList', 'StyleSheet', 'flex'],
  ai: ['system', 'user', 'temperature', 'JSON', 'stream', 'tools', 'context'],
  bughunt: ['===', '>=', 'return', 'await', 'const', 'length', 'null', 'try'],
  projects: ['const', 'async', 'await', 'return', 'fetch', 'export', 'import'],
};

function inferLang(course: CourseId, code?: string): 'py' | 'js' | 'html' | 'none' {
  if (code && code.trimStart().startsWith('<')) return 'html';
  if (course === 'python') return 'py';
  if (course === 'web') return 'html';
  if (course === 'devtools') return 'none';
  return 'js';
}

function generateFillChoices(step: FillStep, course: CourseId): string[] {
  if (step.choices && step.choices.length >= 2) {
    return step.choices;
  }
  const primary = step.answers[0]?.trim() || '';
  if (!primary) return [];

  const distractors: string[] = [];
  const addCandidate = (cand: string) => {
    const clean = cand.trim();
    if (!clean) return;
    if (clean === primary) return;
    if (step.answers.some((a) => a.trim().toLowerCase() === clean.toLowerCase())) return;
    if (distractors.some((d) => d.toLowerCase() === clean.toLowerCase())) return;
    distractors.push(clean);
  };

  // 1. Exact lookup (case-sensitive, then case-insensitive)
  const exactPool =
    EXACT_DISTRACTORS[primary] ||
    EXACT_DISTRACTORS[primary.toLowerCase()] ||
    EXACT_DISTRACTORS[primary.toUpperCase()];
  if (exactPool) {
    for (const c of exactPool) addCandidate(c);
  }

  // 2. Structural smart distractors based on answer shape
  if (distractors.length < 3) {
    if (/^\d+$/.test(primary)) {
      const n = Number(primary);
      addCandidate(String(n + 1));
      addCandidate(String(Math.max(0, n - 1)));
      addCandidate(String(n === 0 ? 2 : n * 2));
    } else if (/^-[a-zA-Z]+$/.test(primary)) {
      for (const fl of ['-a', '-f', '-r', '-m', '-v', '-p']) addCandidate(fl);
    } else if (/^--[a-z-]+$/.test(primary)) {
      for (const fl of ['--save', '--force', '--all', '--dev', '--init']) addCandidate(fl);
    } else if (primary.startsWith('.') && primary.length > 2) {
      for (const m of ['.map', '.filter', '.trim', '.split', '.join', '.get']) addCandidate(m);
    } else if (/^<\/?[a-z0-9-]+>$/i.test(primary)) {
      for (const tag of ['<div>', '<span>', '<section>', '<main>', '<header>']) addCandidate(tag);
    } else if (/^['"].*['"]$/.test(primary)) {
      const quote = primary[0];
      const inner = primary.slice(1, -1);
      addCandidate(inner); // missing quotes distractor
      addCandidate(`${quote}${inner}s${quote}`);
      addCandidate(`${quote}none${quote}`);
    } else if (primary.includes(':')) {
      const parts = primary.split(':');
      if (parts.length === 2 && /^\d*$/.test(parts[0]) && /^\d*$/.test(parts[1])) {
        addCandidate(`${parts[1]}:${parts[0]}`);
        addCandidate(`1:${parts[1] || '3'}`);
        addCandidate(`0:${Number(parts[1] || 2) + 1}`);
      }
    }
  }

  // 3. Fill remaining slots from course pool
  if (distractors.length < 3) {
    const pool = COURSE_FALLBACK_POOL[course] || COURSE_FALLBACK_POOL.js;
    for (const cand of pool) {
      if (distractors.length >= 3) break;
      addCandidate(cand);
    }
  }

  const picked = [primary, ...distractors.slice(0, 3)];
  return deterministicShuffle(picked, `${step.q}|${step.code}|${primary}`);
}

function looksLikeProse(line: string): boolean {
  const t = line.trim();
  if (/^(When|Never|Always|Remember|Tip|Note|Use|Avoid|Make|Check|Keep)\s+[a-z]/i.test(t)) return true;
  if (/\([a-z]+\s+[a-z]+.*\)\s*$/i.test(t) && !/[{};=<>]/.test(t)) return true;
  return false;
}

/**
 * Cleanly tokenizes a single short line of code into 3–5 Mimo-sized tokens.
 */
function tokenizeForAssemble(line: string): { tokens: string[]; joinWith: '' | ' ' } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 8 || trimmed.length > 68) return null;
  if (trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith('/*')) return null;
  if (looksLikeProse(trimmed)) return null;

  // JSX / HTML element with attribute: `<button onClick={handleReset}>Reset</button>`
  const jsxMatch = trimmed.match(/^(<[a-zA-Z0-9-]+)\s+([a-zA-Z-]+=(?:"[^"]*"|\{[^}]+\}))(\s*\/?>.*)$/);
  if (jsxMatch && jsxMatch[1].length <= 20 && jsxMatch[2].length <= 32 && jsxMatch[3].length <= 28) {
    return { tokens: [jsxMatch[1], jsxMatch[2], jsxMatch[3].trim()], joinWith: ' ' };
  }

  // ES import: `import { formatPrice } from "./format";`
  const importMatch = trimmed.match(/^(import)\s+(\{[^}]+\}|[a-zA-Z0-9_$*]+)\s+(from)\s+(['"][^'"]+['"];?)$/);
  if (importMatch) {
    return { tokens: [importMatch[1], importMatch[2], importMatch[3], importMatch[4]], joinWith: ' ' };
  }

  // SQL SELECT ... FROM ... WHERE ...
  const sqlMatch = trimmed.match(/^(SELECT\s+.+?)\s+(FROM\s+\w+)\s+(WHERE\s+.+?)(;?)$/i);
  if (sqlMatch) {
    return { tokens: [sqlMatch[1], sqlMatch[2], `${sqlMatch[3]}${sqlMatch[4]}`], joinWith: ' ' };
  }

  // Prefer whitespace splitting if it yields 3–5 clean syntactic chunks
  const wsParts = trimmed.split(/\s+/).filter(Boolean);
  if (wsParts.length >= 3 && wsParts.length <= 5) {
    if (wsParts.every((p) => p.length <= 26)) {
      return { tokens: wsParts, joinWith: ' ' };
    }
  }

  // Method / function call: `foo(bar)`
  const callMatch = trimmed.match(/^([a-zA-Z0-9_.$]+)\(([^()]{1,28})\)(;?)$/);
  if (callMatch) {
    const [, fnName, args, semi] = callMatch;
    return { tokens: [fnName, '(', args, `)${semi}`], joinWith: '' };
  }

  // Assignment like `const total = foo(bar)`
  const assignMatch = trimmed.match(/^((?:const|let|var)\s+)?([a-zA-Z0-9_.[\]]+)\s*(=)\s*(.+)$/);
  if (assignMatch) {
    const [, decl, lhs, eq, rhs] = assignMatch;
    const tokens: string[] = [];
    if (decl) tokens.push(decl.trim());
    tokens.push(lhs, eq, rhs.trim());
    if (tokens.length >= 3 && tokens.length <= 5 && tokens.every((t) => t.length <= 28)) {
      return { tokens, joinWith: ' ' };
    }
  }

  // CSS declaration inside selector or standalone: `.grid { display: grid; gap: 16px; }`
  const cssDeclMatch = trimmed.match(/^([a-z-]+:)\s*([^;]+;)$/i);
  if (cssDeclMatch && cssDeclMatch[2].trim().includes(' ')) {
    const valParts = cssDeclMatch[2].trim().split(/\s+/);
    if (valParts.length >= 2 && valParts.length <= 4) {
      return { tokens: [cssDeclMatch[1], ...valParts], joinWith: ' ' };
    }
  }

  return null;
}

function buildAssembleFromLesson(lesson: Lesson): AssembleStep | null {
  const fillStep = lesson.steps.find((s): s is FillStep => s.t === 'fill');
  const candidates: { line: string; prompt: string; why: string; context?: string }[] = [];

  if (fillStep && fillStep.answers[0]) {
    const filledFull = fillStep.code.replace('___', fillStep.answers[0]);
    const filledLines = filledFull.split('\n');
    const blankLineIdx = fillStep.code.split('\n').findIndex((ln) => ln.includes('___'));
    if (blankLineIdx >= 0 && filledLines[blankLineIdx]) {
      const contextLines = filledLines.slice(0, blankLineIdx).join('\n').trim();
      candidates.push({
        line: filledLines[blankLineIdx],
        prompt: `Tap the code blocks in order to build this line: ${fillStep.q.replace(/\.$/, '')}.`,
        why: fillStep.why,
        context: contextLines || undefined,
      });
    }
  }

  // Candidate 2: Key line from primary TeachStep code
  const teachSteps = lesson.steps.filter((s): s is TeachStep => s.t === 'teach' && Boolean(s.code));
  for (const ts of teachSteps) {
    const lines = (ts.code || '').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (
        trimmed.length >= 10 &&
        trimmed.length <= 64 &&
        !trimmed.startsWith('#') &&
        !trimmed.startsWith('//') &&
        !trimmed.startsWith('/*') &&
        !trimmed.startsWith('}') &&
        !trimmed.startsWith('{')
      ) {
        candidates.push({
          line: trimmed,
          prompt: `Assemble this key line from "${ts.title}" by tapping the blocks in order.`,
          why: ts.text,
        });
      }
    }
  }

  // Candidate 3: Clean line from practice/web solution as warm-up before coding
  for (const st of lesson.steps) {
    if (st.t === 'practice' || st.t === 'web') {
      const lines = st.solution.split('\n');
      for (const ln of lines) {
        const trimmed = ln.trim();
        if (
          trimmed.length >= 10 &&
          trimmed.length <= 64 &&
          !trimmed.startsWith('#') &&
          !trimmed.startsWith('//') &&
          !trimmed.startsWith('}') &&
          !trimmed.startsWith('{')
        ) {
          candidates.push({
            line: trimmed,
            prompt: 'Warm up before coding: tap the blocks in order to assemble this line.',
            why: st.hint,
          });
        }
      }
    }
  }

  for (const cand of candidates) {
    const tokenized = tokenizeForAssemble(cand.line);
    if (!tokenized) continue;
    const { tokens: solution, joinWith } = tokenized;

    const solLower = new Set(solution.map((s) => s.toLowerCase()));
    const pool: string[] = [];
    for (const tok of solution) {
      const related = EXACT_DISTRACTORS[tok] || EXACT_DISTRACTORS[tok.toLowerCase()];
      if (related) pool.push(...related);
    }
    pool.push(...(COURSE_FALLBACK_POOL[lesson.course] || COURSE_FALLBACK_POOL.js));

    const distractors: string[] = [];
    for (const d of pool) {
      if (distractors.length >= 2) break;
      if (!solLower.has(d.toLowerCase()) && !distractors.some((x) => x.toLowerCase() === d.toLowerCase())) {
        distractors.push(d);
      }
    }
    if (distractors.length === 0) continue;

    const rawBank = [...solution, ...distractors];
    const shuffled = deterministicShuffle(rawBank, `${lesson.id}|assemble|${solution.join('|')}`);
    if (shuffled.length > 1 && solution.every((tok, idx) => shuffled[idx] === tok)) {
      const first = shuffled.shift();
      if (first !== undefined) shuffled.push(first);
    }

    return {
      t: 'assemble',
      q: cand.prompt,
      context: cand.context,
      solution,
      tokens: shuffled,
      joinWith,
      why: cand.why,
      lang: inferLang(lesson.course, cand.line),
    };
  }

  return null;
}

interface SpotMatcher {
  regex: RegExp;
  prompt: string;
  why: string;
}

const SPOT_MATCHERS: SpotMatcher[] = [
  {
    regex: /\breturn\b/,
    prompt: 'Tap the line that returns a value back to the caller.',
    why: 'The return statement hands the computed result back to whatever called the function.',
  },
  {
    regex: /\bawait\b/,
    prompt: 'Tap the line that pauses until an asynchronous operation finishes.',
    why: 'await waits for the Promise to resolve before moving to the next line.',
  },
  {
    regex: /\buseState\s*\(/,
    prompt: 'Tap the line that declares reactive component state.',
    why: 'useState creates a state value and setter that triggers a re-render when updated.',
  },
  {
    regex: /\buseEffect\s*\(/,
    prompt: 'Tap the line that registers a side effect in this component.',
    why: 'useEffect runs synchronization logic (like fetching or subscriptions) after render.',
  },
  {
    regex: /\bfetch\s*\(/,
    prompt: 'Tap the line that sends the network HTTP request.',
    why: 'fetch() initiates the HTTP request and returns a Promise for the response.',
  },
  {
    regex: /\b(except|catch)\b/,
    prompt: 'Tap the line that catches and recovers from an error.',
    why: 'This handler runs only when the preceding try block throws an error.',
  },
  {
    regex: /\bWHERE\b/i,
    prompt: 'Tap the SQL line that filters which rows match.',
    why: 'The WHERE clause filters rows before returning results.',
  },
  {
    regex: /\baddEventListener\b/,
    prompt: 'Tap the line that attaches an interactive event listener.',
    why: 'addEventListener wires a callback to run whenever that user event fires.',
  },
  {
    regex: /\b(for|while)\b/,
    prompt: 'Tap the line that starts the loop.',
    why: 'This line controls how many times the indented/braced loop body repeats.',
  },
  {
    regex: /^\s*if\b/,
    prompt: 'Tap the line that checks a condition to branch execution.',
    why: 'An if condition evaluates to true or false to decide which path runs.',
  },
  {
    regex: /\b(console\.log|print)\s*\(/,
    prompt: 'Tap the line that outputs a result to the console.',
    why: 'This call prints the evaluated value so you can inspect the program’s output.',
  },
  {
    regex: /\bdisplay\s*:\s*(flex|grid)/i,
    prompt: 'Tap the CSS line that turns on the modern layout mode.',
    why: 'Setting display to flex or grid enables structured two-dimensional or row/column alignment.',
  },
];

function buildSpotFromLesson(lesson: Lesson): SpotStep | null {
  const teachSteps = lesson.steps.filter((s): s is TeachStep => s.t === 'teach' && Boolean(s.code));
  for (const ts of teachSteps) {
    const rawCode = (ts.code || '').trim();
    const lines = rawCode.split('\n');
    if (lines.length < 3 || lines.length > 8) continue;

    for (const matcher of SPOT_MATCHERS) {
      const matchingIndices = lines
        .map((ln, idx) => ({ ln, idx }))
        .filter(({ ln }) => {
          const t = ln.trim();
          if (!t || t.startsWith('#') || t.startsWith('//')) return false;
          return matcher.regex.test(ln);
        });

      // Only create a SpotStep if there is a SINGLE unambiguous matching line!
      if (matchingIndices.length === 1) {
        return {
          t: 'spot',
          q: matcher.prompt,
          code: rawCode,
          correctLine: matchingIndices[0].idx,
          why: matcher.why,
          lang: ts.lang || inferLang(lesson.course, rawCode),
        };
      }
    }
  }
  return null;
}

/**
 * Enhances every lesson across all 10 tracks with Mimo-style progressive scaffolding:
 *   Explain -> Quick Multiple-Choice -> Interactive Code Spot / Tap-to-Assemble -> Tap-to-Fill -> Write Code
 *
 * Lessons that already include custom hand-crafted `assemble` / `spot` / `choices`
 * keep all hand-crafted steps intact while ensuring every `fill` step has tap-to-fill chips.
 */
export function applyMimoScaffolding(lesson: Lesson): Lesson {
  const hasAssemble = lesson.steps.some((s) => s.t === 'assemble');
  const hasSpot = lesson.steps.some((s) => s.t === 'spot');

  // 1. Upgrade every FillStep with tap-to-fill code token choices
  const upgradedSteps: LessonStep[] = lesson.steps.map((step) => {
    if (step.t === 'fill') {
      const choices = generateFillChoices(step, lesson.course);
      return choices.length >= 2 ? { ...step, choices } : step;
    }
    return step;
  });

  // If the lesson is already hand-crafted with assemble or spot, keep its exact sequence
  if (hasAssemble && hasSpot) {
    return { ...lesson, steps: upgradedSteps };
  }

  const nextSteps = [...upgradedSteps];

  // 2. Insert an interactive Spot-the-Line code inspection after the first QuizStep if missing
  if (!hasSpot) {
    const spotStep = buildSpotFromLesson(lesson);
    if (spotStep) {
      const firstQuizIdx = nextSteps.findIndex((s) => s.t === 'quiz');
      const insertAt = firstQuizIdx >= 0 ? firstQuizIdx + 1 : Math.min(1, nextSteps.length);
      nextSteps.splice(insertAt, 0, spotStep);
    }
  }

  // 3. Insert an interactive Tap-to-Assemble code block right before the first Fill/Practice/Web step if missing
  if (!hasAssemble) {
    const assembleStep = buildAssembleFromLesson(lesson);
    if (assembleStep) {
      const firstFillIdx = nextSteps.findIndex((s) => s.t === 'fill');
      const firstCodeIdx = nextSteps.findIndex((s) => s.t === 'practice' || s.t === 'web');
      const insertAt =
        firstFillIdx >= 0
          ? firstFillIdx
          : firstCodeIdx >= 0
            ? firstCodeIdx
            : nextSteps.length;
      nextSteps.splice(insertAt, 0, assembleStep);
    }
  }

  return {
    ...lesson,
    steps: nextSteps,
  };
}
