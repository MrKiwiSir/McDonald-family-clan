// Reads the family Google Sheet, scrambles it with the family passphrase,
// and writes site/data.enc. Nothing readable about the family is saved in the repository.
import XLSX from 'xlsx';
import { pbkdf2Sync, createCipheriv, randomBytes } from 'node:crypto';
import fs from 'node:fs';

const { FAMILY_PASSPHRASE: PASS, SHEET_ID, SHEET_FILE, GITHUB_SHA } = process.env;
const fail = m => { console.error('\n' + m + '\n'); process.exit(1); };
if (!PASS) fail('Missing the FAMILY_PASSPHRASE secret. Add it under Settings > Secrets and variables > Actions.');
if (!SHEET_ID && !SHEET_FILE) fail('Missing the SHEET_ID secret. Add it under Settings > Secrets and variables > Actions.');

// The app makes the same change before checking a typed passphrase
export const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');

let buf;
if (SHEET_FILE) buf = fs.readFileSync(SHEET_FILE);
else {
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`, { redirect: 'follow' });
  if (!r.ok || !/spreadsheetml/.test(r.headers.get('content-type') || ''))
    fail(`Could not read the Google Sheet (HTTP ${r.status}). Its sharing must be "Anyone with the link".`);
  buf = Buffer.from(await r.arrayBuffer());
}
const wb = XLSX.read(buf, { type: 'buffer', cellFormula: true });
const fam = wb.Sheets['Family'], grp = wb.Sheets['Groups'];
if (!fam) fail('The sheet needs a tab named "Family".');

const cell = (ws, r, c) => ws[XLSX.utils.encode_cell({ r, c })];
const text = (ws, r, c) => { const x = cell(ws, r, c); return x ? String(x.w ?? x.v ?? '').trim() : ''; };
const link = (ws, r, c) => {
  const x = cell(ws, r, c); if (!x) return '';
  const u = x.l?.Target || /HYPERLINK\(\s*"([^"]+)"/i.exec(x.f || '')?.[1] || (/^https?:\/\//.test(String(x.v)) ? String(x.v) : '');
  return u ? u.replace(/^http:/, 'https:') : '';
};
const MON = ['january','february','march','april','may','june','july','august','september','october','november','december'];

// Find the header row and its columns by name
const rg = XLSX.utils.decode_range(fam['!ref']);
let H = -1; for (let r = rg.s.r; r <= Math.min(rg.e.r, 20); r++) if (/^goes by$/i.test(text(fam, r, 0))) { H = r; break; }
if (H < 0) fail('Could not find the "Goes by" header in the Family tab.');
const col = {}; for (let c = 0; c <= rg.e.c; c++) col[text(fam, H, c).toLowerCase()] = c;
const need = ['goes by', 'last name', 'birthday', 'year', 'street address', 'city', 'state', 'zip', 'phone'];
for (const n of need) if (!(n in col)) fail(`The Family tab is missing the "${n}" column.`);
const g = (r, n) => n in col ? text(fam, r, col[n]) : '';

const people = [], ids = new Set();
for (let r = H + 1; r <= rg.e.r; r++) {
  const name = g(r, 'goes by'); if (!name) continue;
  let id = name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'p'; while (ids.has(id)) id += '2'; ids.add(id);
  const b = /([a-z]+)\s*(\d*)/i.exec(g(r, 'birthday')), m = b ? MON.indexOf(b[1].toLowerCase()) + 1 : 0;
  const y = +g(r, 'year') || 0, zip = g(r, 'zip').replace(/\D/g, '').padStart(5, '0').slice(0, 5);
  const ph = g(r, 'phone').split(/\bor\b|\//)[0].replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  people.push({
    id, name, last: g(r, 'last name'),
    full: [g(r, 'first name'), g(r, 'middle name').replace(/\?$/, ''), g(r, 'last name')].filter(Boolean).join(' '),
    m: m > 0 ? m : 0, d: b && b[2] ? +b[2] : 0, y: y > 1880 ? y : 0,
    street: g(r, 'street address'), city: g(r, 'city'), st: g(r, 'state').toUpperCase(), zip: zip === '00000' ? '' : zip,
    ig: 'instagram' in col ? link(fam, r, col.instagram) : '', fb: 'facebook' in col ? link(fam, r, col.facebook) : '',
    phone: ph.length === 10 ? '+1' + ph : ''
  });
}

const groups = [];
if (grp) {
  const gr = XLSX.utils.decode_range(grp['!ref']);
  for (let r = 1; r <= gr.e.r; r++) {
    const name = text(grp, r, 0); if (!name) continue;
    const who = [];
    for (const n of text(grp, r, 1).split(',').map(s => s.trim()).filter(Boolean)) {
      const p = people.find(p => p.name.toLowerCase() === n.toLowerCase());
      if (p) who.push(p.id); else console.warn(`Group "${name}": no one goes by "${n}"`);
    }
    groups.push({ id: 'g' + r, name, who, top: /^top/i.test(text(grp, r, 2)) });
  }
}

const updated = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
const payload = { people, groups, sheet: SHEET_ID ? `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit` : '', updated };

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
