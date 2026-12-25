import { parseQueryString } from '../query-string';

describe('parseQueryString', () => {
  it.each([
    ['', {}],
    ['a=1&b=x%20y+z', { a: '1', b: 'x y z' }],
    ['a=1&a=2&a=3', { a: ['1', '2', '3'] }],
    ['a[]=1', { a: ['1'] }],
    ['a%5B%5D=1&a%5B%5D=2', { a: ['1', '2'] }],
    ['a[]=1&a=2', { a: ['1', '2'] }],
    ['a=%', { a: '%' }],
  ])('should read %j', (text, expected) => {
    expect({ ...parseQueryString(text) }).toEqual(expected);
  });

  it('should not reach the prototype', () => {
    const query = parseQueryString('__proto__=1&constructor=2');

    expect(Object.keys(query)).toEqual(['__proto__', 'constructor']);
    expect(({} as Record<string, unknown>).constructor).toBe(Object);
  });
});
