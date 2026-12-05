'use strict';

// Sort by calendar date, not the server's local timezone or string order.
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'];
function monthNumber(value) {
  const name = value.toLowerCase().replace(/\.$/, '');
  return MONTHS.findIndex(month => month === name || month.slice(0, 3) === name || (month === 'september' && name === 'sept')) + 1;
}

function dateKey(year, month = 1, day = 1) {
  year = Number(year); month = Number(month); day = Number(day);
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return year * 10000 + month * 100 + day;
}

function deathDateKey(value) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ')
    .replace(/^(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?),?\s+/i, '')
    .replace(/(\d)(?:st|nd|rd|th)\b/gi, '$1');
  let m;
  // ISO date (optionally with a time); preserve the stated calendar date.
  if ((m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i))) return dateKey(m[1], m[2], m[3]);
  // US numeric dates, including single-digit month/day.
  if ((m = text.match(/^(\d{1,2})([/.\-])(\d{1,2})\2(\d{4})$/))) return dateKey(m[4], m[1], m[3]);
  if ((m = text.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/))) return dateKey(m[1], m[2], m[3]);
  if ((m = text.match(/^([a-z]+\.?)\s+(\d{1,2}),?\s+(\d{4})$/i))) return dateKey(m[3], monthNumber(m[1]), m[2]);
  if ((m = text.match(/^(\d{1,2})\s+([a-z]+\.?),?\s+(\d{4})$/i))) return dateKey(m[3], monthNumber(m[2]), m[1]);
  // Partial dates: use the first day of the known month/year for ordering only.
  if ((m = text.match(/^([a-z]+\.?)\s+(\d{4})$/i))) return dateKey(m[2], monthNumber(m[1]));
  if ((m = text.match(/^(\d{4})-(\d{1,2})$/))) return dateKey(m[1], m[2]);
  if ((m = text.match(/^(\d{4})$/))) return dateKey(m[1]);
  return null;
}

function sortNoticesByDeath(records) {
  return records.map(record => ({ record, date: deathDateKey(record.death) }))
    .sort((a, b) => {
      // Unrecognized/missing death dates go after all known dates, before the archive.
      const byDate = (b.date ?? -1) - (a.date ?? -1);
      if (byDate) return byDate;
      // Deterministic ties so the provider's feed order cannot change pagination.
      const left = String(a.record.id ?? '');
      const right = String(b.record.id ?? '');
      return left < right ? -1 : left > right ? 1 : 0;
    }).map(item => item.record);
}

function planSearchPage(notices, offset, limit) {
  const feedPage = sortNoticesByDeath(notices).slice(offset, offset + limit);
  return {
    feedPage,
    archiveStart: Math.max(0, offset - notices.length),
    archiveSlots: Math.max(0, limit - feedPage.length),
  };
}

module.exports = { deathDateKey, sortNoticesByDeath, planSearchPage };
