'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { deathDateKey, sortNoticesByDeath, planSearchPage } = require('../libs/noticeOrder');

const feeds = [
  { id: 'p1', death: 'November 28, 2026' },
  { id: 'p2', death: '12/1/2026' },
  { id: 'p3', death: '' },
  { id: 'f1', death: '2026-11-25' },
  { id: 'f2', death: 'Dec. 3, 2026' },
  { id: 'f3', death: 'unknown' },
];
const ids = records => records.map(record => record.id);

test('parses common death date formats without timezone shifts', () => {
  for (const value of ['2026-12-03', '12/3/2026', '12-03-2026', '2026/12/03', 'December 3, 2026', 'Dec. 3rd, 2026', 'Thursday, December 3, 2026', '3 December 2026', '2026-12-03T23:00:00-06:00']) {
    assert.equal(deathDateKey(value), 20261203, value);
  }
  assert.equal(deathDateKey('2024-02-29'), 20240229);
  assert.equal(deathDateKey('February 2026'), 20260201);
  assert.equal(deathDateKey('2026'), 20260101);
  for (const value of [null, '', 'unknown', '2025-02-29', '2026-04-31', '13/3/2026', 'Foo 3, 2026', '2026-00-01']) assert.equal(deathDateKey(value), null, String(value));
});

test('merges both feeds newest first, puts undated notices last, and does not mutate inputs', () => {
  assert.deepEqual(ids(sortNoticesByDeath(feeds)), ['f2', 'p2', 'p1', 'f1', 'f3', 'p3']);
  assert.deepEqual(ids(feeds), ['p1', 'p2', 'p3', 'f1', 'f2', 'f3']);
});

test('ties are deterministic across changing feed order', () => {
  const records = [{ id: 'z', death: '12/3/2026' }, { id: 'a', death: '2026-12-03' }];
  assert.deepEqual(ids(sortNoticesByDeath(records)), ['a', 'z']);
  assert.deepEqual(ids(sortNoticesByDeath([...records].reverse())), ['a', 'z']);
});

test('global pagination only enters the library archive after all notices', () => {
  const archive = [{ id: 'archive-2', death: '2026-12-04' }, { id: 'archive-1', death: '1980' }];
  const page = (offset, limit) => {
    const { feedPage, archiveStart, archiveSlots } = planSearchPage(feeds, offset, limit);
    return ids([...feedPage, ...archive.slice(archiveStart, archiveStart + archiveSlots)]);
  };
  assert.deepEqual(page(0, 4), ['f2', 'p2', 'p1', 'f1']);
  assert.deepEqual(page(4, 4), ['f3', 'p3', 'archive-2', 'archive-1']);
  assert.deepEqual(page(6, 2), ['archive-2', 'archive-1']);
  assert.deepEqual(page(7, 2), ['archive-1']);
  assert.deepEqual(page(8, 2), []);
  assert.deepEqual(planSearchPage([], 5, 12), { feedPage: [], archiveStart: 5, archiveSlots: 12 });
});

test('a death date filled from the archive is considered before sorting', () => {
  const records = [{ id: 'a', death: null }, { id: 'b', death: '2026-11-01' }];
  records[0].death = '2026-12-03';
  assert.deepEqual(ids(planSearchPage(records, 0, 1).feedPage), ['a']);
});
