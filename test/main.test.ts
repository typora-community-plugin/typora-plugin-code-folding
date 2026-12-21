import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { editor } from 'typora'
import { path } from '@typora-community-plugin/core'
import CodeFoldingPlugin from '../src/main'


type ModeResult = Record<string, unknown>
type ModeFactory = () => ModeResult
type Modes = Record<string, any>

interface FakeScript {
  dataset: Record<string, string>
  src: string
  removed: boolean
  remove: () => void
}

const MANIFEST = {
  id: 'typora-community-plugin.code-folding',
  dir: '/vault/plugin',
}

const FOLD_SCRIPTS = [
  './addon/fold/foldcode.js',
  './addon/fold/foldgutter.js',
  './addon/fold/brace-fold.js',
  './addon/fold/xml-fold.js',
  './addon/fold/markdown-fold.js',
  './addon/fold/comment-fold.js',
  './addon/fold/indent-fold.js',
]

let scripts: FakeScript[]
let appendedScripts: FakeScript[]

function createPlugin() {
  return new CodeFoldingPlugin({} as any, MANIFEST as any) as any
}

function createCodeMirror(modes: Modes = {}) {
  return {
    modes,
    defineMode: vi.fn((name: string, factory: ModeFactory) => {
      modes[name] = factory
    }),
  }
}

function installCodeMirror(codeMirror: unknown) {
  ;(globalThis as any).CodeMirror = codeMirror
}

function createCodeBlock(cutters: string[] | undefined) {
  return {
    getOption: vi.fn((name: string) => (name === 'gutters' ? cutters : undefined)),
    setOption: vi.fn(),
  }
}

beforeEach(() => {
  scripts = []
  appendedScripts = []

  // start each test with a fresh, undecorated editor so decorations from
  // previous tests do not leak through the shared module mock
  ;(editor as any).fences = {
    addCodeBlock: vi.fn((_fence: unknown, cm: unknown) => cm),
  }

  vi.stubGlobal('document', {
    createElement: vi.fn((tag: string) => {
      expect(tag).toBe('script')
      const script: FakeScript = {
        dataset: {},
        src: '',
        removed: false,
        remove: vi.fn(() => {
          script.removed = true
        }),
      }
      scripts.push(script)
      return script
    }),
    head: {
      appendChild: vi.fn((script: FakeScript) => {
        appendedScripts.push(script)
        return script
      }),
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete (globalThis as any).CodeMirror
})


describe('script loading', () => {
  it('importScript appends a script pointing to the manifest directory', () => {
    const plugin = createPlugin()

    const dispose = plugin.importScript('./addon/fold/foldcode.js')

    expect(scripts).toHaveLength(1)
    expect(appendedScripts).toEqual([scripts[0]])
    expect(scripts[0].dataset.by).toBe(MANIFEST.id)
    expect(scripts[0].src).toBe('file://' + path.join(MANIFEST.dir, './addon/fold/foldcode.js'))
    expect(scripts[0].removed).toBe(false)

    dispose()

    expect(scripts[0].removed).toBe(true)
  })

  it('registerScript removes the script when the plugin unloads', () => {
    const plugin = createPlugin()

    plugin.registerScript('./addon/fold/brace-fold.js')
    const script = scripts[0]
    expect(script.removed).toBe(false)

    plugin.unload()

    expect(script.removed).toBe(true)
  })
})

describe('onload', () => {
  it('registers all CodeMirror fold addons in order', () => {
    const plugin = createPlugin()

    plugin.onload()

    expect(scripts.map(s => s.src)).toEqual(
      FOLD_SCRIPTS.map(url => 'file://' + path.join(MANIFEST.dir, url)),
    )
    expect(scripts.every(s => s.dataset.by === MANIFEST.id)).toBe(true)
    expect(appendedScripts).toEqual(scripts)
  })

  it('decorates editor.fences.addCodeBlock to enable fold gutters', () => {
    const plugin = createPlugin()
    plugin.onload()

    const cm = createCodeBlock(['existing-gutter'])
    const result = editor.fences.addCodeBlock({} as any, cm as any)

    expect(result).toBe(cm)
    expect(cm.setOption).toHaveBeenNthCalledWith(1, 'foldGutter', true)
    expect(cm.setOption).toHaveBeenNthCalledWith(2, 'gutters', [
      'existing-gutter',
      'CodeMirror-foldgutter',
    ])
  })

  it('adds the fold gutter when no gutters are configured', () => {
    const plugin = createPlugin()
    plugin.onload()

    const cm = createCodeBlock(undefined)
    editor.fences.addCodeBlock({} as any, cm as any)

    expect(cm.setOption).toHaveBeenNthCalledWith(2, 'gutters', ['CodeMirror-foldgutter'])
  })

  it('decorates modes when a code block is added', () => {
    const modes: Modes = {}
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()
    plugin.onload()

    const originalRuby = vi.fn(() => ({}))
    modes.ruby = originalRuby

    editor.fences.addCodeBlock({} as any, createCodeBlock(undefined) as any)

    expect(modes.ruby).not.toBe(originalRuby)
    expect(modes.ruby().fold).toBe('indent')
  })

  it('decorates modes when CodeMirror.defineMode is called later', () => {
    const codeMirror = createCodeMirror({})
    installCodeMirror(codeMirror)
    const plugin = createPlugin()
    plugin.onload()

    codeMirror.defineMode('ruby', () => ({}))
    codeMirror.defineMode('sql', () => ({}))
    codeMirror.defineMode('yaml', () => ({}))
    const javascript = vi.fn(() => ({}))
    codeMirror.defineMode('javascript', javascript)

    expect(codeMirror.modes.ruby().fold).toBe('indent')
    expect(codeMirror.modes.sql().fold).toBe('indent')
    expect(codeMirror.modes.yaml().fold).toBe('indent')
    expect(codeMirror.modes.javascript).toBe(javascript)
  })

  it('restores everything on unload', () => {
    const modes: Modes = {
      ruby: vi.fn(() => ({})),
      sql: vi.fn(() => ({})),
      yaml: vi.fn(() => ({})),
    }
    const originals = { ...modes }
    installCodeMirror(createCodeMirror(modes))
    const originalAddCodeBlock = editor.fences.addCodeBlock
    const plugin = createPlugin()

    plugin.onload()

    expect(editor.fences.addCodeBlock).not.toBe(originalAddCodeBlock)
    expect(modes.ruby).not.toBe(originals.ruby)
    expect(modes.sql).not.toBe(originals.sql)
    expect(modes.yaml).not.toBe(originals.yaml)

    plugin.unload()

    expect(editor.fences.addCodeBlock).toBe(originalAddCodeBlock)
    expect(modes.ruby).toBe(originals.ruby)
    expect(modes.sql).toBe(originals.sql)
    expect(modes.yaml).toBe(originals.yaml)
    expect(scripts.every(s => s.removed)).toBe(true)
  })
})

describe('tryDecorateMode', () => {
  it('does nothing when CodeMirror is unavailable', () => {
    const plugin = createPlugin()

    expect(() => plugin.tryDecorateMode()).not.toThrow()
  })

  it('does nothing when CodeMirror has no modes', () => {
    installCodeMirror({})
    const plugin = createPlugin()

    expect(() => plugin.tryDecorateMode()).not.toThrow()
  })

  it('sets fold to indent for ruby, sql and yaml modes', () => {
    const modes: Modes = {
      ruby: () => ({ token: 'ruby-token' }),
      sql: () => ({ token: 'sql-token' }),
      yaml: () => ({ token: 'yaml-token' }),
    }
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    plugin.tryDecorateMode()

    for (const lang of ['ruby', 'sql', 'yaml']) {
      const result = modes[lang]()
      expect(result.fold).toBe('indent')
      expect(result.token).toBe(`${lang}-token`)
    }
  })

  it('preserves the result object identity', () => {
    const result = { token: 'custom' }
    const modes: Modes = {
      ruby: () => result,
    }
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    plugin.tryDecorateMode()

    expect(modes.ruby()).toBe(result)
    expect(result.fold).toBe('indent')
  })

  it('leaves non-target modes untouched', () => {
    const python = vi.fn(() => ({ token: 'python' }))
    const modes: Modes = { python, ruby: () => ({}) }
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    plugin.tryDecorateMode()

    expect(modes.python).toBe(python)
    expect(modes.python().fold).toBeUndefined()
    expect(modes.ruby().fold).toBe('indent')
  })

  it('uses brace-paren, brace and indent helpers for newly supported modes', () => {
    const modes: Modes = {
      clojure: () => ({}),
      commonlisp: () => ({}),
      mathematica: () => ({}),
      scheme: () => ({}),
      smalltalk: () => ({}),
      perl: () => ({}),
      nginx: () => ({}),
      toml: () => ({}),
      apache: () => ({}),
      haskell: () => ({}),
      lua: () => ({}),
      pascal: () => ({}),
      vb: () => ({}),
      velocity: () => ({ fold: 'velocity' }),
    }
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    plugin.tryDecorateMode()

    expect(modes.clojure().fold).toBe('brace-paren')
    expect(modes.commonlisp().fold).toBe('brace-paren')
    expect(modes.mathematica().fold).toBe('brace-paren')
    expect(modes.scheme().fold).toBe('brace-paren')
    expect(modes.smalltalk().fold).toBe('brace-paren')
    expect(modes.perl().fold).toBe('brace')
    expect(modes.nginx().fold).toBe('brace')
    expect(modes.toml().fold).toBe('brace')
    expect(modes.apache().fold).toBe('indent')
    expect(modes.haskell().fold).toBe('indent')
    expect(modes.lua().fold).toBe('indent')
    expect(modes.pascal().fold).toBe('indent')
    expect(modes.vb().fold).toBe('indent')
    expect(modes.velocity().fold).toBe('indent')
  })

  it('skips modes that are not functions', () => {
    const modes: Modes = {
      ruby: () => ({}),
      sql: { not: 'a function' },
      yaml: null,
    }
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    expect(() => plugin.tryDecorateMode()).not.toThrow()

    expect(modes.sql).toEqual({ not: 'a function' })
    expect(modes.yaml).toBeNull()
    expect(modes.ruby().fold).toBe('indent')
  })

  it('does not decorate the same mode twice', () => {
    const originalRuby = vi.fn(() => ({}))
    const modes: Modes = { ruby: originalRuby }
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    plugin.tryDecorateMode()
    const wrappedRuby = modes.ruby
    plugin.tryDecorateMode()

    expect(wrappedRuby).not.toBe(originalRuby)
    expect(modes.ruby).toBe(wrappedRuby)
  })

  it('decorates modes that appear after an earlier call', () => {
    const modes: Modes = {}
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    const originalRuby = vi.fn(() => ({}))
    modes.ruby = originalRuby
    plugin.tryDecorateMode()
    expect(modes.ruby).not.toBe(originalRuby)

    const originalSql = vi.fn(() => ({}))
    const originalYaml = vi.fn(() => ({}))
    modes.sql = originalSql
    modes.yaml = originalYaml
    plugin.tryDecorateMode()

    expect(modes.sql).not.toBe(originalSql)
    expect(modes.yaml).not.toBe(originalYaml)
    expect(modes.sql().fold).toBe('indent')
    expect(modes.yaml().fold).toBe('indent')
  })

  it('stops decorating once all target modes are fixed', () => {
    const modes: Modes = {
      ruby: () => ({}),
      sql: () => ({}),
      yaml: () => ({}),
    }
    installCodeMirror(createCodeMirror(modes))
    const plugin = createPlugin()

    plugin.tryDecorateMode()

    const replacementRuby = vi.fn(() => ({}))
    modes.ruby = replacementRuby
    plugin.tryDecorateMode()

    expect(modes.ruby).toBe(replacementRuby)
  })
})
