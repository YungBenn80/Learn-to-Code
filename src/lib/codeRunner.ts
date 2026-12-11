export interface RunResult {
  stdout: string;
  err: string;
}

const MAX_OUTPUT = 100_000;

function cap(s: string): string {
  if (s.length <= MAX_OUTPUT) return s;
  return s.slice(0, MAX_OUTPUT) + '\n... (output truncated at 100 KB)';
}

/**
 * Executes JavaScript in an isolated Web Worker with a hard timeout
 * and captures console.log / console.error including settled Promises.
 */
export function runJavaScript(code: string, timeoutMs = 5000): Promise<RunResult> {
  return new Promise((resolve) => {
    const workerSrc = `
      self.onmessage = async (e) => {
        const logs = [];
        const errs = [];
        const fmt = (v) => {
          if (typeof v === 'string') return v;
          if (v === undefined) return 'undefined';
          if (v === null) return 'null';
          if (typeof v === 'object') {
            try { return JSON.stringify(v); } catch { return String(v); }
          }
          return String(v);
        };
        const console = {
          log: (...args) => logs.push(args.map(fmt).join(' ')),
          info: (...args) => logs.push(args.map(fmt).join(' ')),
          warn: (...args) => logs.push(args.map(fmt).join(' ')),
          error: (...args) => errs.push(args.map(fmt).join(' ')),
        };
        try {
          const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
          const fn = new AsyncFunction('console', e.data);
          await fn(console);
          // Allow microtasks & immediately-resolved promises to flush
          await new Promise((r) => setTimeout(r, 25));
          self.postMessage({ stdout: logs.join('\\n'), err: errs.join('\\n') });
        } catch (err) {
          const msg = err && err.message ? err.name + ': ' + err.message : String(err);
          self.postMessage({ stdout: logs.join('\\n'), err: (errs.length ? errs.join('\\n') + '\\n' : '') + msg });
        }
      };
    `;

    const blob = new Blob([workerSrc], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    let settled = false;

    const cleanup = () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({
          stdout: '',
          err: 'Execution timed out after 5 seconds (check for an infinite loop).',
        });
      }
    }, timeoutMs);

    worker.onmessage = (ev) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          stdout: cap(String(ev.data?.stdout ?? '')),
          err: cap(String(ev.data?.err ?? '')),
        });
      }
    };

    worker.onerror = (ev) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          stdout: '',
          err: ev.message || 'JavaScript execution error.',
        });
      }
    };

    worker.postMessage(code);
  });
}

// Persistent Pyodide worker for fast Python 3 WebAssembly execution after first load
let pyWorker: Worker | null = null;
let pyWorkerUrl: string | null = null;
let pyReady = false;
let pyReqId = 0;

interface PendingPy {
  resolve: (r: RunResult) => void;
  timer: number;
}
const pendingPy = new Map<number, PendingPy>();

function createPyWorker(): Worker {
  const workerSrc = `
    let pyodide = null;
    let sqliteLoaded = false;

    async function ensurePyodide() {
      if (!pyodide) {
        importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.js');
        pyodide = await loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/' });
      }
      return pyodide;
    }

    self.onmessage = async (e) => {
      const { id, code } = e.data;
      try {
        const py = await ensurePyodide();
        if (!sqliteLoaded && /\\bsqlite3\\b/.test(code)) {
          await py.loadPackage('sqlite3');
          sqliteLoaded = true;
        }
        py.globals.set('__user_code__', code);
        const resultProxy = await py.runPythonAsync(\`
import io, sys, traceback
_out = io.StringIO()
_err = io.StringIO()
_old_out, _old_err = sys.stdout, sys.stderr
sys.stdout, sys.stderr = _out, _err
_ns = {"__name__": "__main__"}
try:
    exec(__user_code__, _ns)
except Exception:
    traceback.print_exc(file=_err)
finally:
    sys.stdout, sys.stderr = _old_out, _old_err
(_out.getvalue(), _err.getvalue())
\`);
        const [stdout, err] = resultProxy.toJs();
        resultProxy.destroy();
        self.postMessage({ id, stdout, err });
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        self.postMessage({ id, stdout: '', err: 'Python runtime error: ' + msg });
      }
    };
  `;

  const blob = new Blob([workerSrc], { type: 'application/javascript' });
  pyWorkerUrl = URL.createObjectURL(blob);
  const w = new Worker(pyWorkerUrl);

  w.onmessage = (ev) => {
    pyReady = true;
    const { id, stdout, err } = ev.data || {};
    const entry = pendingPy.get(id);
    if (entry) {
      window.clearTimeout(entry.timer);
      pendingPy.delete(id);
      entry.resolve({
        stdout: cap(String(stdout ?? '')),
        err: cap(String(err ?? '')),
      });
    }
  };

  w.onerror = (ev) => {
    const msg = ev.message || 'Failed to load the Python 3 WebAssembly runtime.';
    pendingPy.forEach((entry) => {
      window.clearTimeout(entry.timer);
      entry.resolve({ stdout: '', err: msg });
    });
    pendingPy.clear();
    resetPyWorker();
  };

  return w;
}

function resetPyWorker() {
  if (pyWorker) {
    pyWorker.terminate();
    pyWorker = null;
  }
  if (pyWorkerUrl) {
    URL.revokeObjectURL(pyWorkerUrl);
    pyWorkerUrl = null;
  }
  pyReady = false;
}

export function isPythonWarm(): boolean {
  return pyReady;
}

export function runPython(code: string, timeoutMs = 20000): Promise<RunResult> {
  return new Promise((resolve) => {
    if (!pyWorker) {
      pyWorker = createPyWorker();
    }
    const id = ++pyReqId;
    const effectiveTimeout = pyReady ? Math.min(timeoutMs, 10000) : Math.max(timeoutMs, 35000);
    const timer = window.setTimeout(() => {
      const entry = pendingPy.get(id);
      if (entry) {
        pendingPy.delete(id);
        resetPyWorker();
        resolve({
          stdout: '',
          err: 'Python execution timed out (check for an infinite loop or slow network on first load).',
        });
      }
    }, effectiveTimeout);

    pendingPy.set(id, { resolve, timer });
    pyWorker.postMessage({ id, code });
  });
}

export async function runCode(lang: 'py' | 'js', code: string): Promise<RunResult> {
  if (lang === 'js') {
    return runJavaScript(code);
  }
  return runPython(code);
}
