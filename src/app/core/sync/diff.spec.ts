import { diffList } from './diff';

describe('diffList', () => {
  const a = { id: 'a', amount: 100 };
  const b = { id: 'b', amount: 200 };

  it('reports added, changed and removed items only', () => {
    const c = { id: 'c', amount: 300 };
    const diff = diffList([a, b], [a, { ...b, amount: 250 }, c]);
    expect(diff.upserts).toEqual([{ id: 'b', amount: 250 }, c]);
    expect(diff.deletes).toEqual([]);

    expect(diffList([a, b], [b]).deletes).toEqual(['a']);
  });

  it('ignores copies with the same content, key order or undefined fields', () => {
    const prev = [{ id: 'x', note: 'hi', paidDate: undefined as string | undefined }];
    const next = [{ paidDate: undefined, note: 'hi', id: 'x' }];
    expect(diffList(prev, next)).toEqual({ upserts: [], deletes: [] });
  });
});
