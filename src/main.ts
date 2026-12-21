import 'codemirror/addon/fold/foldgutter.css'
import { Plugin, decorate, path } from '@typora-community-plugin/core'
import { editor } from 'typora'


type FoldHelper = 'indent' | 'brace' | 'brace-paren'

/**
 * CodeMirror modes that do not declare a `fold` helper on their own.
 *
 * Most modes in Typora's bundle already work through `fold: "brace"`,
 * `fold: "indent"` or a helper registered for their mode name/helperType
 * (e.g. markdown and xml). The entries below fill the gap for the rest.
 */
const FOLD_HELPERS: Record<string, FoldHelper> = {
  // Indentation / keyword-delimited blocks
  abap: 'indent',
  apache: 'indent',
  apl: 'indent',
  asciiarmor: 'indent',
  assembly: 'indent',
  cmake: 'indent',
  cobol: 'indent',
  diff: 'indent',
  dockerfile: 'indent',
  dtd: 'indent',
  dylan: 'indent',
  elixir: 'indent',
  elm: 'indent',
  erlang: 'indent',
  forth: 'indent',
  fortran: 'indent',
  gas: 'indent',
  gherkin: 'indent',
  haskell: 'indent',
  http: 'indent',
  hxml: 'indent',
  jade: 'indent',
  jinja2: 'indent',
  livescript: 'indent',
  lua: 'indent',
  makefile: 'indent',
  mbox: 'indent',
  mllike: 'indent',
  modelica: 'indent',
  nsis: 'indent',
  pascal: 'indent',
  pegjs: 'indent',
  properties: 'indent',
  pseudocode: 'indent',
  pug: 'indent',
  'rst-base': 'indent',
  ruby: 'indent',
  sas: 'indent',
  spreadsheet: 'indent',
  sql: 'indent',
  stex: 'indent',
  tiddlywiki: 'indent',
  tiki: 'indent',
  turtle: 'indent',
  twig: 'indent',
  url: 'indent',
  vb: 'indent',
  vbscript: 'indent',
  velocity: 'indent',
  verilog: 'indent',
  vhdl: 'indent',
  yacas: 'indent',
  yaml: 'indent',

  // Curly-brace blocks
  cypher: 'brace',
  d: 'brace',
  glsl: 'brace',
  haxe: 'brace',
  idl: 'brace',
  nginx: 'brace',
  perl: 'brace',
  perl6: 'brace',
  protobuf: 'brace',
  q: 'brace',
  r: 'brace',
  sparql: 'brace',
  tcl: 'brace',
  toml: 'brace',
  webidl: 'brace',
  xquery: 'brace',
  yara: 'brace',

  // Lisp-family / parenthesis-based blocks
  clojure: 'brace-paren',
  commonlisp: 'brace-paren',
  mathematica: 'brace-paren',
  scheme: 'brace-paren',
  smalltalk: 'brace-paren',
}

interface CodeMirrorGlobal {
  modes?: Record<string, unknown>
  defineMode?: (...args: unknown[]) => unknown
}

function getCodeMirror() {
  return (globalThis as { CodeMirror?: CodeMirrorGlobal }).CodeMirror
}

export default class extends Plugin {

  private _isModeFixed = false
  private _fixedModes = new Set<string>()

  onload() {

    this.registerScript('./addon/fold/foldcode.js')
    this.registerScript('./addon/fold/foldgutter.js')
    this.registerScript('./addon/fold/brace-fold.js')
    this.registerScript('./addon/fold/xml-fold.js')
    this.registerScript('./addon/fold/markdown-fold.js')
    this.registerScript('./addon/fold/comment-fold.js')
    this.registerScript('./addon/fold/indent-fold.js')

    this.tryDecorateMode()
    const codeMirror = getCodeMirror()
    if (codeMirror) {
      this.register(
        decorate.afterCall(codeMirror, 'defineMode', () => this.tryDecorateMode()))
    }
    this.register(
      decorate.returnValue(editor.fences, 'addCodeBlock', (_, cm) => {
        this.tryDecorateMode()

        const gutters = cm.getOption('gutters') ?? []
        // @ts-ignore
        cm.setOption('foldGutter', true)
        cm.setOption('gutters', [...gutters, 'CodeMirror-foldgutter'])
        return cm
      }))
  }

  tryDecorateMode() {
    if (this._isModeFixed) return

    const modes = getCodeMirror()?.modes
    if (!modes) return

    for (const [lang, fold] of Object.entries(FOLD_HELPERS)) {
      if (this._fixedModes.has(lang)) continue
      if (typeof modes[lang] !== 'function') continue

      this._fixedModes.add(lang)
      this.register(
        decorate.returnValue(modes, lang, (_, results) => {
          if (results) results.fold = fold
          return results
        }))
    }

    this._isModeFixed = this._fixedModes.size === Object.keys(FOLD_HELPERS).length
  }

  registerScript(url: string) {
    this.register(this.importScript(url))
  }

  importScript(url: string) {
    const script = document.createElement('script')
    script.dataset.by = this.manifest.id
    script.src = 'file://' + path.join(this.manifest.dir!, url)
    document.head.appendChild(script)
    return () => script.remove()
  }
}
