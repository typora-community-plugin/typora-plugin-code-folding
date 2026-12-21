import 'codemirror/addon/fold/foldgutter.css'
import { Plugin, decorate, path } from '@typora-community-plugin/core'
import { editor } from 'typora'


const FOLD_BY_INDENT = ['ruby', 'sql', 'yaml']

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

    for (const lang of FOLD_BY_INDENT) {
      if (this._fixedModes.has(lang)) continue
      if (typeof modes[lang] !== 'function') continue

      this._fixedModes.add(lang)
      this.register(
        decorate.returnValue(modes, lang, (_, results) => {
          results.fold = 'indent'
          return results
        }))
    }

    this._isModeFixed = this._fixedModes.size === FOLD_BY_INDENT.length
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
