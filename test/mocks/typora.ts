// `typora` is provided by the host app at runtime. Tests replace
// `editor.fences` with fresh mocks in `beforeEach`.
export const editor = {
  fences: {
    addCodeBlock: (_fence: unknown, cm: unknown) => cm,
  },
}
