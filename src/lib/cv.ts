import { Directory, File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** CV designs the user picks before filling the form. */
export type CvTemplate = 'modern' | 'classic' | 'sidebar' | 'simple';
export const CV_TEMPLATES: { id: CvTemplate; color: string }[] = [
  { id: 'modern', color: '#1E2D78' },
  { id: 'classic', color: '#222222' },
  { id: 'sidebar', color: '#0A6E8A' },
  { id: 'simple', color: '#D90F2E' },
];

export interface CvRow {
  a: string; // degree / position
  b: string; // institute / organisation
  c: string; // year & marks / duration
}

export interface CvData {
  template?: CvTemplate; // chosen design; none yet = the template picker shows first
  photo?: string; // small square JPEG as a data: URI, optional
  name: string;
  father: string;
  nationality: string;
  passport: string;   // optional
  dob: string;
  phone: string;
  email: string;
  address: string;
  objective: string;
  education: CvRow[];
  experience: CvRow[];
  certificates?: CvRow[]; // certificate / institute / year
  awards?: CvRow[];       // award / given by / year
  skills: string;
  languages: string;
}

export const EMPTY_CV: CvData = {
  name: '', father: '', nationality: '', passport: '', dob: '', phone: '', email: '', address: '',
  objective: 'Seeking a challenging position where I can use my skills and dedication to contribute to the organisation and grow professionally.',
  education: [{ a: '', b: '', c: '' }],
  experience: [],
  certificates: [],
  awards: [],
  skills: '',
  languages: 'Urdu, English',
};

export type CvField = 'name' | 'nationality' | 'dob' | 'phone' | 'email';

/** Day-month-year typed as 01-01-2000, 1/1/2000 or 01.01.2000; null when it is not a real date. */
export function parseDob(s: string): Date | null {
  const m = s.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [+m[1]!, +m[2]!, +m[3]!];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}

/**
 * Field problems that must be fixed before the PDF is made, as i18n keys.
 * Name, nationality, date of birth and phone are required; email is optional but must be real when given.
 */
export function validateCv(d: CvData): Partial<Record<CvField, string>> {
  const e: Partial<Record<CvField, string>> = {};
  if (d.name.trim().length < 3 || !/^[\p{L} .'-]+$/u.test(d.name.trim())) e.name = 'cvErrName';
  if (d.nationality.trim().length < 3) e.nationality = 'required';
  const dob = parseDob(d.dob);
  const age = dob ? (Date.now() - dob.getTime()) / (365.25 * 86400000) : 0;
  if (!dob || age < 15 || age > 70) e.dob = 'cvErrDob';
  // any international mobile: 8-15 digits, optional +
  if (!/^\+?\d{8,15}$/.test(d.phone.replace(/[\s()-]/g, ''))) e.phone = 'cvErrPhone';
  if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.email.trim())) e.email = 'cvErrEmail';
  return e;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function rows(list: CvRow[], heads: [string, string, string]) {
  const filled = list.filter((r) => r.a.trim() || r.b.trim());
  if (!filled.length) return '';
  return `<table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${filled
    .map((r) => `<tr><td>${esc(r.a)}</td><td>${esc(r.b)}</td><td>${esc(r.c)}</td></tr>`)
    .join('')}</tbody></table>`;
}

function chips(csv: string) {
  return csv.split(',').map((x) => x.trim()).filter(Boolean).map((x) => `<span class="chip">${esc(x)}</span>`).join('');
}

/** Template colours + layout. Every template has the same sections, only the design changes. */
const STYLE: Record<CvTemplate, string> = {
  modern: `
  body { font-family: Helvetica, Arial, sans-serif; color: #16224F; font-size: 12.5px; }
  .head { background: linear-gradient(135deg,#141F57,#2D55A8); color: #fff; padding: 22px 26px; border-radius: 14px; display: flex; align-items: center; gap: 20px; }
  .head img { width: 96px; height: 96px; border-radius: 12px; object-fit: cover; border: 3px solid rgba(255,255,255,.8); }
  .head h1 { margin: 0; font-size: 26px; } .head p { margin: 6px 0 0; opacity: .9; }
  h2 { color: #1E2D78; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; border-bottom: 2px solid #1E2D78; padding-bottom: 4px; margin: 22px 0 10px; }
  th { background: #EEF2FA; color: #1E2D78; } .chip { background: #E5EAF7; color: #141F57; }`,
  classic: `
  body { font-family: Georgia, 'Times New Roman', serif; color: #222; font-size: 12.5px; }
  .head { text-align: center; border-bottom: 3px double #222; padding-bottom: 14px; }
  .head img { width: 90px; height: 90px; border-radius: 50%; object-fit: cover; margin-bottom: 8px; }
  .head h1 { margin: 0; font-size: 28px; letter-spacing: 2px; text-transform: uppercase; } .head p { margin: 6px 0 0; color: #555; }
  h2 { font-size: 13.5px; text-transform: uppercase; letter-spacing: 2px; border-bottom: 1px solid #222; padding-bottom: 3px; margin: 20px 0 10px; }
  th { background: #f2f2f2; color: #222; } .chip { background: #f0f0f0; color: #222; border: 1px solid #ccc; }`,
  sidebar: `
  body { font-family: Helvetica, Arial, sans-serif; color: #1d2b33; font-size: 12px; }
  .wrap { display: flex; }
  .side { width: 34%; background: #0A6E8A; color: #fff; padding: 22px 16px; border-radius: 12px; }
  .side img { width: 110px; height: 110px; border-radius: 50%; object-fit: cover; display: block; margin: 0 auto 12px; border: 3px solid rgba(255,255,255,.8); }
  .side h1 { font-size: 20px; text-align: center; margin: 0 0 14px; }
  .side h2 { color: #fff; border-bottom: 1px solid rgba(255,255,255,.5); }
  .side .grid { display: block; } .side .grid div { margin-bottom: 6px; } .side .grid div b { display: block; color: rgba(255,255,255,.75); min-width: 0; }
  .side .chip { background: rgba(255,255,255,.18); color: #fff; }
  .main { width: 66%; padding: 6px 0 0 20px; }
  h2 { color: #0A6E8A; font-size: 13.5px; text-transform: uppercase; letter-spacing: 1px; border-bottom: 2px solid #0A6E8A; padding-bottom: 4px; margin: 18px 0 10px; }
  th { background: #E6F3F7; color: #0A6E8A; } .chip { background: #E6F3F7; color: #0A6E8A; }`,
  simple: `
  body { font-family: Helvetica, Arial, sans-serif; color: #1f1f1f; font-size: 12.5px; }
  .head { display: flex; align-items: center; gap: 18px; padding-bottom: 12px; border-bottom: 4px solid #D90F2E; }
  .head img { width: 84px; height: 84px; border-radius: 8px; object-fit: cover; }
  .head h1 { margin: 0; font-size: 26px; } .head p { margin: 6px 0 0; color: #555; }
  h2 { font-size: 14px; border-left: 5px solid #D90F2E; padding-left: 8px; margin: 22px 0 10px; }
  th { background: #f6f6f6; color: #333; } .chip { background: #FDE8EB; color: #8a0a1e; }`,
};

const BASE = `@page { margin: 28px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 22px; }
  .grid div b { display: inline-block; min-width: 105px; color: #5d6577; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; } th { text-align: left; padding: 7px 8px; font-size: 11.5px; }
  td { padding: 7px 8px; border-bottom: 1px solid #e3e6ec; }
  .chip { display: inline-block; padding: 4px 10px; border-radius: 12px; margin: 0 6px 6px 0; font-size: 11.5px; }
  .foot { margin-top: 30px; color: #9aa2b1; font-size: 10px; text-align: center; }`;

export function cvHtml(d: CvData): string {
  const tpl: CvTemplate = d.template ?? 'modern';
  const info: [string, string][] = [
    ['Nationality', d.nationality], ['Passport No.', d.passport], ['Date of Birth', d.dob],
    ['Phone', d.phone], ['Email', d.email], ['Address', d.address],
  ];
  const photo = d.photo?.startsWith('data:image/') ? `<img src="${d.photo}">` : '';
  const name = esc(d.name || 'Your Name');
  const objective = d.objective.trim() ? `<h2>Career Objective</h2><p>${esc(d.objective)}</p>` : '';
  const personal = `<h2>Personal Information</h2><div class="grid">${info.filter(([, v]) => v.trim()).map(([k, v]) => `<div><b>${k}</b> ${esc(v)}</div>`).join('')}</div>`;
  const lists = [
    d.education.some((r) => r.a.trim()) ? `<h2>Education</h2>${rows(d.education, ['Degree / Course', 'Institute', 'Year'])}` : '',
    d.experience.some((r) => r.a.trim()) ? `<h2>Experience</h2>${rows(d.experience, ['Position', 'Organisation', 'Duration'])}` : '',
    d.certificates?.some((r) => r.a.trim()) ? `<h2>Certificates &amp; Courses</h2>${rows(d.certificates, ['Certificate / Course', 'Institute', 'Year'])}` : '',
    d.awards?.some((r) => r.a.trim()) ? `<h2>Awards &amp; Achievements</h2>${rows(d.awards, ['Award', 'Given by', 'Year'])}` : '',
  ].join('');
  const skills = d.skills.trim() ? `<h2>Skills</h2>${chips(d.skills)}` : '';
  const langs = d.languages.trim() ? `<h2>Languages</h2>${chips(d.languages)}` : '';
  const declaration = '<h2>Declaration</h2><p>I hereby declare that the information given above is true to the best of my knowledge.</p>';
  const content = tpl === 'sidebar'
    ? `<div class="wrap"><div class="side">${photo}<h1>${name}</h1>${personal}${skills}${langs}</div><div class="main">${objective}${lists}${declaration}</div></div>`
    : `<div class="head">${photo}<div><h1>${name}</h1><p>${esc([d.phone, d.email].filter(Boolean).join('  •  '))}</p></div></div>${objective}${personal}${lists}${skills}${langs}${declaration}`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE}${STYLE[tpl]}</style></head><body>${content}<div class="foot">Made with Khaleej Rozgar</div></body></html>`;
}

const fileName = (d: CvData) => `CV-${(d.name || 'Khaleej-Rozgar').trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.pdf`;

/**
 * Saves the CV as a PDF file on the phone. Android: the user picks a folder (Downloads is fine) and the
 * file is written there. iOS: the share sheet ("Save to Files"). Returns false when the user cancels.
 */
export async function downloadCv(d: CvData): Promise<boolean> {
  const html = cvHtml(d);
  if (Platform.OS === 'web') { await Print.printAsync({ html }); return true; }
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (Platform.OS === 'android') {
    let dir: Directory;
    // open the picker in Documents (Android does not let apps use the Download root itself)
    try { dir = await Directory.pickDirectoryAsync('content://com.android.externalstorage.documents/document/primary%3ADocuments'); } catch { return false; }
    const target = dir.createFile(fileName(d), 'application/pdf');
    target.write(new Uint8Array(await new File(uri).arrayBuffer()));
    return true;
  }
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: fileName(d), UTI: 'com.adobe.pdf' });
  return true;
}

/** Renders the CV to a PDF and opens the share sheet (WhatsApp, email, save to files…). */
export async function exportCv(d: CvData): Promise<void> {
  const html = cvHtml(d);
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'CV', UTI: 'com.adobe.pdf' });
  } else {
    await Print.printAsync({ uri });
  }
}
