// Browser Python 3 runtime. Pyodide files are same-origin under vendor/pyodide/.
const rootUrl = () => new URL('.', location.href.split('#')[0])
const pyodideBase = () => new URL('vendor/pyodide/', rootUrl()).href

let runtimePromise
let fileCache

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = resolve
    script.onerror = () => reject(new Error('Python 运行环境加载失败'))
    document.head.appendChild(script)
  })
}

async function loadExamFiles() {
  if (fileCache) return fileCache
  const names = ['file1.txt', 'ihad.txt', 'result.txt']
  const entries = await Promise.all(names.map(async name => {
    const response = await fetch(new URL('python-files/' + name, rootUrl()))
    if (!response.ok) throw new Error('配套文件读取失败')
    return [name, await response.text()]
  }))
  fileCache = Object.fromEntries(entries)
  return fileCache
}

export async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      if (typeof globalThis.loadPyodide !== 'function') {
        await loadClassicScript(pyodideBase() + 'pyodide.js')
      }
      const pyodide = await globalThis.loadPyodide({ indexURL: pyodideBase() })
      await loadExamFiles()
      writeExamFiles(pyodide, fileCache)
      return pyodide
    })().catch(error => {
      runtimePromise = null
      throw error
    })
  }
  return runtimePromise
}

const SETUP = `
import builtins, os, sys, io, traceback
os.makedirs("/exam/O", exist_ok=True)
os.makedirs("/exam/P", exist_ok=True)

def _map_path(file):
    if isinstance(file, bytes):
        try:
            file = file.decode()
        except Exception:
            return file
    if not isinstance(file, str):
        return file
    raw = file.replace("\\\\", "/")
    key = raw
    if len(raw) >= 2 and raw[1] == ":":
        key = raw[0].upper() + raw[1:]
    aliases = {
        "D:/ihad.txt": "/exam/ihad.txt",
        "D:/P/ihad.txt": "/exam/ihad.txt",
        "D:/O/ihad.txt": "/exam/ihad.txt",
        "D:/result.txt": "/exam/result.txt",
        "D:/O/result.txt": "/exam/result.txt",
        "D:/P/result.txt": "/exam/result.txt",
        "D:/file1.txt": "/exam/file1.txt",
        "D:/file2.txt": "/exam/file2.txt",
        "D:/file3.txt": "/exam/file3.txt",
        "ihad.txt": "/exam/ihad.txt",
        "result.txt": "/exam/result.txt",
        "file1.txt": "/exam/file1.txt",
        "file2.txt": "/exam/file2.txt",
        "file3.txt": "/exam/file3.txt",
        "./ihad.txt": "/exam/ihad.txt",
        "./result.txt": "/exam/result.txt",
        "./file1.txt": "/exam/file1.txt",
        "./file2.txt": "/exam/file2.txt",
        "./file3.txt": "/exam/file3.txt",
    }
    return aliases.get(key, aliases.get(raw, file))

if not hasattr(builtins, "_xueshiban_open"):
    builtins._xueshiban_open = builtins.open
def _open(file, *args, **kwargs):
    return builtins._xueshiban_open(_map_path(file), *args, **kwargs)
builtins.open = _open

class _NeedInput(Exception):
    def __init__(self, prompt):
        self.prompt = prompt

_INPUTS = []
_INTERACTIVE = False
_ECHO_INPUT = True

def _input(prompt=""):
    prompt = "" if prompt is None else str(prompt)
    if _INPUTS:
        value = str(_INPUTS.pop(0))
        if _ECHO_INPUT:
            sys.stdout.write(prompt + value + "\\n")
        return value
    if _INTERACTIVE:
        if prompt:
            sys.stdout.write(prompt)
        raise _NeedInput(prompt)
    raise EOFError("程序还在等待输入，但这次没有更多输入了。")

builtins.input = _input
`

function writeExamFiles(pyodide, files) {
  try { pyodide.FS.mkdir('/exam') } catch { /* already created */ }
  try { pyodide.FS.mkdir('/exam/O') } catch { /* already created */ }
  try { pyodide.FS.mkdir('/exam/P') } catch { /* already created */ }
  pyodide.FS.writeFile('/exam/ihad.txt', files['ihad.txt'])
  pyodide.FS.writeFile('/exam/result.txt', files['result.txt'])
  pyodide.FS.writeFile('/exam/file1.txt', files['file1.txt'])
  pyodide.FS.writeFile('/exam/O/result.txt', files['result.txt'])
  pyodide.FS.writeFile('/exam/P/ihad.txt', files['ihad.txt'])
  for (const name of ['/exam/file2.txt', '/exam/file3.txt']) {
    try { pyodide.FS.unlink(name) } catch { /* first run */ }
  }
}

function readOutputFile(pyodide, path) {
  try { return pyodide.FS.readFile(path, { encoding: 'utf8' }) } catch { return null }
}

export async function runPython(code, { inputs = [], interactive = false, echoInput = true } = {}) {
  const pyodide = await getRuntime()
  const files = await loadExamFiles()
  writeExamFiles(pyodide, files)
  pyodide.runPython(SETUP)
  pyodide.globals.set('_STUDENT_CODE', code)
  pyodide.runPython(`
_INPUTS = ${JSON.stringify(inputs)}
_INTERACTIVE = ${interactive ? 'True' : 'False'}
_ECHO_INPUT = ${echoInput ? 'True' : 'False'}
_stdout = io.StringIO()
_stderr = io.StringIO()
sys.stdout = _stdout
sys.stderr = _stderr
_status = "ok"
_prompt = ""
_error = ""
try:
    exec(compile(_STUDENT_CODE, "main.py", "exec"), {"__name__": "__main__"})
except _NeedInput as exc:
    _status = "input"
    _prompt = exc.prompt
except Exception:
    _status = "error"
    _error = traceback.format_exc()
finally:
    sys.stdout = sys.__stdout__
    sys.stderr = sys.__stderr__
`)
  const status = pyodide.runPython('_status')
  const stdout = pyodide.runPython('_stdout.getvalue()')
  const stderr = pyodide.runPython('_stderr.getvalue()')
  const filesOut = {
    'file2.txt': readOutputFile(pyodide, '/exam/file2.txt'),
    'file3.txt': readOutputFile(pyodide, '/exam/file3.txt')
  }
  if (status === 'input') {
    return { ok: false, needInput: true, prompt: pyodide.runPython('_prompt'), stdout, stderr, files: filesOut }
  }
  if (status === 'error') {
    const error = pyodide.runPython('_error')
    return { ok: false, stdout, stderr: stderr || error, error, files: filesOut }
  }
  return { ok: true, stdout, stderr, files: filesOut }
}
