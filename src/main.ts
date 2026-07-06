import 'codemirror/addon/fold/foldgutter.css'
import { Plugin, decorate, path } from '@typora-community-plugin/core'
import { editor } from 'typora'
import type * as CodeMirror from 'codemirror'
import * as Locale from './locales/lang.en.json'


const FOLD_BY_INDENT = ['ruby', 'sql', 'yaml']

export default class extends Plugin<typeof Locale> {

  i18n!: I18n<Locale>

  private _isModeFixed = false

  onload() {
    this.i18n = new I18n<Locale>({
      localePath: path.join(this.manifest.dir!, 'locales')
    })

    this.registerScript('./addon/fold/foldcode.js')
    this.registerScript('./addon/fold/foldgutter.js')
    this.registerScript('./addon/fold/brace-fold.js')
    this.registerScript('./addon/fold/xml-fold.js')
    this.registerScript('./addon/fold/markdown-fold.js')
    this.registerScript('./addon/fold/comment-fold.js')
    this.registerScript('./addon/fold/indent-fold.js')

    this.tryDecorateMode()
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
    if (!this._isModeFixed) {
      for (const lang of FOLD_BY_INDENT) {
        this.register(
          // @ts-ignore
          decorate.returnValue(CodeMirror.modes, lang, (_, results) => {
            // @ts-ignore
            results.fold = 'indent'
            return results
          }))
      }
      this._isModeFixed = true
    }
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
