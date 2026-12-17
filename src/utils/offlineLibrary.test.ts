import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_GUIDES } from '../data/guidesData';
import { CONSTRUCTION_LIFEHACKS, LIFEHACK_CATEGORIES } from '../data/lifehacksData';

test('CURATED_GUIDES contains expanded offline guides with unique ids and complete steps', () => {
  assert.ok(CURATED_GUIDES.length >= 18, `Expected at least 18 offline guides, got ${CURATED_GUIDES.length}`);
  const ids = new Set(CURATED_GUIDES.map((g) => g.id));
  assert.equal(ids.size, CURATED_GUIDES.length, 'Guide IDs must be unique');

  for (const guide of CURATED_GUIDES) {
    assert.ok(guide.title.trim().length > 5);
    assert.ok(guide.category.trim().length > 2);
    assert.ok(guide.steps.length >= 4, `Guide ${guide.id} must have at least 4 steps`);
    assert.ok(guide.tools.length >= 2);
    assert.ok(guide.materials.length >= 2);
    assert.ok(guide.commonMistakes.length >= 2);
  }
});

test('CONSTRUCTION_LIFEHACKS contains expanded offline cards across all categories with unique ids', () => {
  assert.ok(
    CONSTRUCTION_LIFEHACKS.length >= 24,
    `Expected at least 24 offline lifehacks, got ${CONSTRUCTION_LIFEHACKS.length}`
  );
  const ids = new Set(CONSTRUCTION_LIFEHACKS.map((lh) => lh.id));
  assert.equal(ids.size, CONSTRUCTION_LIFEHACKS.length, 'Lifehack IDs must be unique');

  const expectedCategories = LIFEHACK_CATEGORIES.filter((c) => c !== 'Все');
  for (const cat of expectedCategories) {
    const count = CONSTRUCTION_LIFEHACKS.filter((lh) => lh.category === cat).length;
    assert.ok(count >= 2, `Category "${cat}" should have at least 2 offline lifehacks, got ${count}`);
  }
});
