# Fold by brace

```javascript
function add(a, b) {
  if (typeof a !== 'number' || typeof b !== 'number') {
    throw new TypeError()
  }
  return a + b
}
```
