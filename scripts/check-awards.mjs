/** Самопроверка разбора официальных названий наград FIRST. */
const { awardMeta, allianceRole, isMajor } = await import('../src/lib/awards.ts');

const cases = [
  ['Inspire Award', 'Inspire Award', 'mci'],
  ['Inspire Award 2nd Place', 'Inspire Award', 'mci'],
  ['Innovate Award sponsored by RTX', 'Innovate Award', 'mci'],
  ['Innovate Award sponsored by RTX 2nd Place', 'Innovate Award', 'mci'],
  ['Winning Alliance - Captain', 'Winning Alliance', 'tournament'],
  ['Finalist Alliance - 1st Team Selected', 'Finalist Alliance', 'tournament'],
  ["Judges' Choice Award", "Judges' Choice Award", 'individual'],
  ['Dean\u2019s List Finalist', "Dean's List", 'individual'],
];

let bad = 0;
for (const [name, label, category] of cases) {
  const meta = awardMeta(name);
  if (meta.label !== label || meta.category !== category) {
    console.error(`FAIL ${name} -> ${meta.label} / ${meta.category}`);
    bad += 1;
  }
}

if (allianceRole('Winning Alliance - Captain', 1)?.code !== 'WAC') { console.error('FAIL captain'); bad += 1; }
if (allianceRole('Winning Alliance - 1st Team Selected', 2)?.code !== 'WAP') { console.error('FAIL partner'); bad += 1; }
if (allianceRole('Finalist Alliance - Captain', 1)?.code !== 'FAC') { console.error('FAIL finalist'); bad += 1; }
if (allianceRole('Inspire Award', 1) !== null) { console.error('FAIL judged is not an alliance'); bad += 1; }
if (!isMajor('Winning Alliance - Captain', 1)) { console.error('FAIL winner is major'); bad += 1; }
if (!isMajor('Inspire Award', 1)) { console.error('FAIL inspire 1 is major'); bad += 1; }
if (isMajor('Inspire Award 2nd Place', 2)) { console.error('FAIL inspire 2 is not major'); bad += 1; }

console.log(bad === 0 ? 'awards: ok' : `awards: ${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
