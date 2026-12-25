// Reads the family Google Sheet, scrambles it with the family passphrase,
// and writes site/data.enc. Nothing readable about the family is saved in the repository.
// Reads the family CSV files from the private data repository, scrambles them with the
// family passphrase, and writes site/data.enc. Nothing readable about the family is saved here.
import { pbkdf2Sync, createCipheriv, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const { FAMILY_PASSPHRASE: PASS, DATA_DIR = 'private-data/McDonald-family-clan', GITHUB_SHA } = process.env;
const EDIT_URL = 'https://github.com/MrKiwiSir/my-private-data/edit/main/McDonald-family-clan/family-contacts.csv';
const fail = m => { console.error('\n' + m + '\n'); process.exit(1); };
if (!PASS) fail('Missing the FAMILY_PASSPHRASE secret. Add it under Settings > Secrets and variables > Actions.');

// The app makes the same change before checking a typed passphrase
const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');

// Reads a CSV file into an array of objects keyed by lower-case header
function csv(file) {
  const f = path.join(DATA_DIR, file);
  if (!fs.existsSync(f)) fail(`Could not find ${f}. Check the DATA_TOKEN secret and the folder name.`);
  const s = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''), rows = [];
  let row = [], v = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { v += '"'; i++ } else if (c === '"') q = false; else v += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(v); v = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(v); rows.push(row); row = []; v = ''; }
    else v += c;
  }
  if (v || row.length) { row.push(v); rows.push(row); }
  const head = rows.shift().map(h => h.trim().toLowerCase());
  return rows.filter(r => r.some(x => x.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}
const MON = ['january','february','march','april','may','june','july','august','september','october','november','december'];

const people = [], ids = new Set();
for (const [n, r] of csv('family-contacts.csv').entries()) {
  const name = r['goes by']; if (!name) { console.warn(`Row ${n + 2}: no "Goes by" name, skipped`); continue; }
  let id = name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'p'; while (ids.has(id)) id += '2'; ids.add(id);
  const b = /([a-z]+)\s*(\d*)/i.exec(r.birthday || ''), m = b ? MON.indexOf(b[1].toLowerCase()) + 1 : 0;
  const y = +r.year || 0, zip = (r.zip || '').replace(/\D/g, '').padStart(5, '0').slice(0, 5);
  const ph = (r.phone || '').split(/\bor\b|\//)[0].replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const url = u => /^https?:\/\//i.test(u || '') ? u.replace(/^http:/i, 'https:') : '';
  people.push({
    id, name, last: r['last name'] || '',
    full: [r['first name'], (r['middle name'] || '').replace(/\?$/, ''), r['last name']].filter(Boolean).join(' '),
    m: m > 0 ? m : 0, d: b && b[2] ? +b[2] : 0, y: y > 1880 ? y : 0,
    street: r['street address'] || '', city: r.city || '', st: (r.state || '').toUpperCase(), zip: zip === '00000' ? '' : zip,
    ig: url(r.instagram), fb: url(r.facebook), phone: ph.length === 10 ? '+1' + ph : '',
    cf: /center finder/i.test(r['app extras'] || ''), edit: /edit links/i.test(r['app extras'] || '')
  });
}

const groups = [];
for (const [n, r] of csv('groups.csv').entries()) {
  if (!r.group) continue;
  const who = [];
  for (const x of (r.members || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const p = people.find(p => p.name.toLowerCase() === x.toLowerCase());
    if (p) who.push(p.id); else console.warn(`Group "${r.group}": no one goes by "${x}"`);
  }
  groups.push({ id: 'g' + (n + 1), name: r.group, who, top: /^top/i.test(r['shown as'] || '') });
}

const updated = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
const payload = { people, groups, sheet: EDIT_URL, updated };

const salt = Buffer.from(fs.readFileSync(new URL('./salt.txt', import.meta.url), 'utf8').trim(), 'base64'), iter = 600000;
const key = pbkdf2Sync(norm(PASS), salt, iter, 32, 'sha256'), iv = randomBytes(12);
const ci = createCipheriv('aes-256-gcm', key, iv);
const ct = Buffer.concat([ci.update(JSON.stringify(payload), 'utf8'), ci.final(), ci.getAuthTag()]);
const out = new URL('../site/', import.meta.url);
fs.writeFileSync(new URL('data.enc', out), JSON.stringify({ v: 1, salt: salt.toString('base64'), iter, iv: iv.toString('base64'), ct: ct.toString('base64') }));

const ver = (GITHUB_SHA || 'local').slice(0, 12);
fs.writeFileSync(new URL('version.txt', out), ver);
const ix = new URL('index.html', out);
fs.writeFileSync(ix, fs.readFileSync(ix, 'utf8').replace('__VERSION__', ver));
console.log(`Scrambled ${people.length} people and ${groups.length} groups.`);
