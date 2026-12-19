export function slugify(text = '') {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function stripHtml(html = '') {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function estimateReadingTime(htmlOrText = '') {
  const words = stripHtml(htmlOrText).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export function extractPreviewHtml(html = '', maxChars = 650) {
  const text = stripHtml(html);
  if (text.length <= maxChars) return html;
  // Return first couple paragraphs or truncated safe excerpt
  const paragraphs = html.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || [];
  if (paragraphs.length > 0) {
    let preview = '';
    for (const p of paragraphs) {
      if ((preview + p).length > maxChars && preview.length > 0) break;
      preview += p;
    }
    if (preview) return preview;
  }
  return `<p>${text.slice(0, maxChars)}...</p>`;
}

export function chunkText(text = '', chunkSize = 800, overlap = 120) {
  const clean = stripHtml(text);
  if (!clean) return [];
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    const end = Math.min(clean.length, start + chunkSize);
    chunks.push(clean.slice(start, end));
    if (end === clean.length) break;
    start = end - overlap;
  }
  return chunks;
}
