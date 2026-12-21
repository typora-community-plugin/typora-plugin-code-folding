import { posix } from 'node:path'


type AnyFunction = (...args: any[]) => any

export const path = {
  join: (...parts: string[]) => posix.join(...parts),
}

export class Plugin {
  manifest: { id: string; dir?: string }
  private _disposables: Array<() => void> = []

  constructor(_app: unknown, manifest: { id: string; dir?: string }) {
    this.manifest = manifest
  }

  register(disposable: () => void) {
    this._disposables.push(disposable)
  }

  unload() {
    for (const dispose of this._disposables.splice(0)) {
      dispose()
    }
  }
}

/**
 * Minimal reimplementation of `@plylrnsdy/decorate.js` (the runtime behind
 * `@typora-community-plugin/core`'s `decorate` export), which is not directly
 * installed in this package.
 */
function decorateFn(object: any, method: string, wrapper: AnyFunction) {
  const originalKey = Symbol.for(`${method}$original`)
  const decoratorsKey = Symbol.for(`${method}$decorators`)
  const original = object[originalKey] ?? object[method]
  if (!object[decoratorsKey]) {
    object[originalKey] = original
    object[decoratorsKey] = []
  }
  object[decoratorsKey].push(wrapper)
  wrap(object, method, original, object[decoratorsKey])
  return () => {
    object[decoratorsKey] = object[decoratorsKey].filter((fn: AnyFunction) => fn !== wrapper)
    wrap(object, method, original, object[decoratorsKey])
  }
}

function wrap(object: any, method: string, original: AnyFunction, wrappers: AnyFunction[]) {
  object[method] = wrappers.reduce(
    (res, wrapper) => wrapper(res.bind(object), res),
    original,
  )
}

decorateFn.parameters = function (object: any, method: string, wrapper: AnyFunction) {
  return decorateFn(object, method, (_: AnyFunction, fn: AnyFunction) => function (this: any, ...args: any[]) {
    return fn.call(this, ...wrapper.call(this, args))
  })
}

decorateFn.returnValue = function (object: any, method: string, wrapper: AnyFunction) {
  return decorateFn(object, method, (_: AnyFunction, fn: AnyFunction) => function (this: any, ...args: any[]) {
    const res = fn.call(this, ...args)
    const wrapped = (ret: any) => wrapper.call(this, args, ret)
    return res instanceof Promise ? res.then(wrapped) : wrapped(res)
  })
}

decorateFn.beforeCall = function (object: any, method: string, listener: AnyFunction) {
  return decorateFn.parameters(object, method, function (this: any, args: any[]) {
    listener.call(this, args)
    return args
  })
}

decorateFn.afterCall = function (object: any, method: string, listener: AnyFunction) {
  return decorateFn.returnValue(object, method, function (this: any, args: any[], res: any) {
    listener.call(this, args, res)
    return res
  })
}

export const decorate = decorateFn as unknown as {
  (object: any, method: string, wrapper: AnyFunction): () => void
  returnValue(object: any, method: string, wrapper: AnyFunction): () => void
  afterCall(object: any, method: string, listener: AnyFunction): () => void
}
