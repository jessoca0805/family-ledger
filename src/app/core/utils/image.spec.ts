import { cropRect } from './image';

describe('cropRect', () => {
  it('沒動過時取置中、短邊填滿的正方形', () => {
    expect(cropRect(400, 200, { cx: 0.5, cy: 0.5, zoom: 1 })).toEqual({ sx: 100, sy: 0, side: 200 });
  });

  it('移到左邊、放大兩倍時取左邊那一塊', () => {
    expect(cropRect(400, 200, { cx: 0.125, cy: 0.25, zoom: 2 })).toEqual({ sx: 0, sy: 0, side: 100 });
  });

  it('範圍超出圖片時會被拉回圖片內', () => {
    expect(cropRect(400, 200, { cx: 1, cy: 1, zoom: 2 })).toEqual({ sx: 300, sy: 100, side: 100 });
  });
});
