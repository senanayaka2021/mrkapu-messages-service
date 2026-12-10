// Wording of the "you have a new message" email, in the recipient's
// auth_users.preferredLanguage. The message text itself is never in the
// email: the member reads it on MrKapu.

export type Lang = 'en' | 'si' | 'ta';

export const langOf = (v: unknown): Lang =>
  v === 'si' || v === 'ta' ? v : 'en';

// Email clients rarely load web fonts, so Sinhala/Tamil lead with fonts that
// ship with Android, iOS/macOS and Windows.
export const FONT: Record<Lang, string> = {
  en: 'Arial,Helvetica,sans-serif',
  si: "'Noto Sans Sinhala','Sinhala Sangam MN','Iskoola Pota','Nirmala UI',Arial,sans-serif",
  ta: "'Noto Sans Tamil','Tamil Sangam MN','Latha','Nirmala UI',Arial,sans-serif",
};

type Copy = {
  // name is the sender's first name and last initial, or null if unknown.
  subject: (name: string | null) => string;
  heading: (name: string | null) => string;
  body: string;
  button: string;
  note: string;
};

export const COPY: Record<Lang, Copy> = {
  en: {
    subject: (n) => (n ? `${n} sent you a message on MrKapu` : 'You have a new message on MrKapu'),
    heading: (n) => (n ? `New message from ${n}` : 'You have a new message'),
    body: 'Sign in to MrKapu to read it and reply.',
    button: 'Read the message',
    note: "You get this email when someone messages you on MrKapu. We won't email you about this chat again until you've read it.",
  },
  si: {
    subject: (n) => (n ? `${n} ඔබට MrKapu හි පණිවිඩයක් එවා ඇත` : 'ඔබට MrKapu හි නව පණිවිඩයක් ඇත'),
    heading: (n) => (n ? `${n} ගෙන් නව පණිවිඩයක්` : 'ඔබට නව පණිවිඩයක් ඇත'),
    body: 'එය කියවා පිළිතුරු දීමට MrKapu වෙත පිවිසෙන්න.',
    button: 'පණිවිඩය කියවන්න',
    note: 'යමෙක් MrKapu හි ඔබට පණිවිඩයක් එවූ විට ඔබට මෙම ඊමේල් ලැබේ. ඔබ එය කියවන තුරු මෙම සංවාදය ගැන අපි නැවත ඊමේල් නොකරමු.',
  },
  ta: {
    subject: (n) => (n ? `${n} உங்களுக்கு MrKapu-வில் ஒரு செய்தி அனுப்பியுள்ளார்` : 'MrKapu-வில் உங்களுக்கு ஒரு புதிய செய்தி உள்ளது'),
    heading: (n) => (n ? `${n} இடமிருந்து புதிய செய்தி` : 'உங்களுக்கு ஒரு புதிய செய்தி'),
    body: 'அதைப் படித்து பதிலளிக்க MrKapu-வில் உள்நுழையவும்.',
    button: 'செய்தியைப் படிக்கவும்',
    note: 'MrKapu-வில் யாராவது உங்களுக்குச் செய்தி அனுப்பும்போது இந்த மின்னஞ்சல் வரும். நீங்கள் அதைப் படிக்கும் வரை இந்த உரையாடலைப் பற்றி மீண்டும் மின்னஞ்சல் அனுப்ப மாட்டோம்.',
  },
};

const APP_URL = 'https://mrkapu.com';

export function esc(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function newMessageEmail(lang: Lang, senderId: string, senderName: string | null) {
  const c = COPY[lang];
  const F = FONT[lang];
  const q = lang === 'en' ? '' : `&lang=${lang}`;
  const href = `${APP_URL}/messages?to=${encodeURIComponent(senderId)}${q}`;
  const subject = c.subject(senderName);
  const heading = esc(c.heading(senderName));
  const html = `<!doctype html><html lang="${lang}"><body style="margin:0;background:#F6F7FB">
<div style="display:none;max-height:0;overflow:hidden">${esc(subject)}</div>
<div style="background:#F6F7FB;padding:28px 16px;font-family:${F}">
  <div style="max-width:600px;margin:0 auto">
    <div style="padding:0 6px 14px;font-size:22px;color:#4D51D6">MrKapu</div>
    <div style="background:#fff;border:1px solid #E8EAF2;border-radius:14px;padding:32px">
      <h1 style="margin:0 0 12px;font-weight:normal;font-size:26px;line-height:${lang === 'en' ? 1.2 : 1.45};color:#1B1D3A">${heading}</h1>
      <p style="margin:0 0 22px;font-size:15px;line-height:23px;color:#515582">${esc(c.body)}</p>
      <a href="${href}" style="display:inline-block;background:#4D51D6;color:#fff;font-weight:bold;font-size:15px;padding:13px 26px;border-radius:999px;text-decoration:none">${esc(c.button)}</a>
    </div>
    <div style="padding:18px 6px 0;font-size:12px;line-height:18px;color:#686C99">${esc(c.note)}</div>
  </div>
</div></body></html>`;
  const text = `${c.heading(senderName)}\n\n${c.body}\n${href}\n\n${c.note}`;
  return { subject, html, text };
}
