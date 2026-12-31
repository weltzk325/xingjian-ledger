import assert from 'node:assert/strict'
import { test } from 'node:test'
import { heights, holdBy, partOf } from '../src/hold'
import { compose } from '../src/pixel'
import { sprites } from '../src/sprites'

test('抓在哪儿就是哪儿', () => {
  assert.equal(partOf(0, 56), 'nape')
  assert.equal(partOf(-24, 56), 'ear')
  assert.equal(partOf(0, 30), 'belly')
  assert.equal(partOf(30, 30), 'side')
  assert.equal(partOf(0, 4), 'feet')
})
test('抓住的那一头朝上：侧面转一个直角，脚转两个，偏开的不超过二十像素', () => {
  assert.deepEqual(holdBy(-30, 33, 66), { part: 'side', turns: 1, shift: 0 })
  assert.deepEqual(holdBy(30, 33, 66), { part: 'side', turns: -1, shift: 0 })
  assert.equal(Math.abs(holdBy(6, 4, 66).turns), 2)
  assert.equal(holdBy(34, 60, 66).shift, -20)
})
test('像素转直角不丢格子，转四次回到原样', () => {
  const pose = {
    flat: 1,
    lean: 0,
    lookX: 0,
    lookY: 0,
    earL: false,
    earR: false,
    tail: 0 as const,
    hang: true,
    face: 'held' as const,
  }
  for (const sprite of Object.values(sprites)) {
    const count = (turns: number) =>
      compose(sprite, { ...pose, turns })
        .flat()
        .filter((c) => c !== '.').length
    const base = compose(sprite, pose)
    for (const turns of [1, 2, 3, -1, -2]) assert.equal(count(turns), count(0))
    assert.deepEqual(compose(sprite, { ...pose, turns: 4 }), base)
    // 顺时针转一下，原来最左边的一列到了最上面
    assert.deepEqual(compose(sprite, { ...pose, turns: 1 })[0], base.map((row) => row[0]).reverse())
    for (const h of heights(sprite)) assert.ok(h > 14 && h <= 24)
  }
})
