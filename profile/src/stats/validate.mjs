// Refuse to publish a snapshot that looks like an API glitch, so a bad run never blanks the profile.
const total = (raw) => raw.years.reduce((a, y) => a + y.total, 0);

export function validate(raw, prev) {
  const fail = (why) => { throw new Error(`GitHub data looks wrong (${why}); keeping the previous cards.`); };
  if (!raw?.years?.length) fail("no contribution years");
  if (!raw.years.every((y) => Array.isArray(y.days) && y.days.length > 0)) fail("empty contribution calendar");
  if (!(total(raw) > 0)) fail("zero contributions");
  if (!raw.user?.repos?.length) fail("no public repos");
  if (prev?.years?.length && total(raw) < total(prev) * 0.5) fail(`total dropped from ${total(prev)} to ${total(raw)}`);
  return raw;
}
