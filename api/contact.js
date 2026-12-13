const recent = new Map();
const minute = 60_000;

// Bound bursts on each warm function instance without storing message contents.
function overLimit(ip) {
  const now = Date.now();
  const entry = recent.get(ip);
  if (entry && entry.expires > now) return ++entry.count > 4;
  if (recent.size >= 2000) {
    for (const [key, bucket] of recent) {
      if (bucket.expires <= now) recent.delete(key);
    }
    if (recent.size >= 2000) return true;
  }
  recent.set(ip, {count: 1, expires: now + minute});
  return false;
}

function readFields(body) {
  const fields = {};
  for (const [key, max] of Object.entries({name: 90, email: 254, subject: 140, message: 4000})) {
    if (typeof body?.[key] !== 'string') return null;
    const text = body[key].trim();
    if (!text || text.length > max || text.includes('\0')) return null;
    if (key !== 'message' && /[\r\n]/.test(text)) return null;
    fields[key] = text;
  }
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(fields.email) ? fields : null;
}

module.exports = async function contact(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  const reject = (status, error) => response.status(status).json({error});
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return reject(405, 'method');
  }
  const headers = request.headers;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(headers.host);
  const origin = (local ? 'http://' : 'https://') + headers.host;
  if (headers.origin && headers.origin !== origin) {
    return reject(403, 'origin');
  }
  if (!/^application\/json(?:;|$)/i.test(headers['content-type'] || '')) return reject(415, 'invalid');
  if (Number(headers['content-length']) > 24000) return reject(413, 'invalid');
  if (request.body?.website) return reject(400, 'invalid');
  const fields = readFields(request.body);
  if (!fields) return reject(400, 'invalid');
  const ip = headers['x-real-ip'] || request.socket.remoteAddress;
  if (overLimit(ip)) return reject(429, 'limit');

  const recipient = process.env.CONTACT_RECIPIENT?.trim();
  if (!recipient || !/^[^\s@/?#]+@[^\s@/?#]+$/.test(recipient)) return reject(503, 'unavailable');
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : origin;
  try {
    const upstream = await fetch('https://formsubmit.co/ajax/' + recipient, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Origin': site,
        'Referer': site + '/'
      },
      body: JSON.stringify({
        ...fields,
        _subject: 'Portfolio · ' + fields.subject,
        _template: 'table',
        _captcha: 'false'
      }),
      signal: AbortSignal.timeout(20000)
    });
    // Never log the request URL, provider body or message fields.
    if (!upstream.ok) {
      console.warn('Contact provider HTTP status', upstream.status);
      return reject(502, 'unavailable');
    }
    const result = await upstream.json();
    if (/activat|confirm your/i.test(result.message)) {
      console.warn('Contact provider requires inbox activation');
      return reject(503, 'unavailable');
    }
    if (String(result.success) !== 'true') {
      console.warn('Contact provider declined the submission');
      return reject(503, 'unavailable');
    }
    return response.status(200).json({sent: true});
  } catch (error) {
    console.warn('Contact provider request failed', error.name);
    return reject(502, 'unavailable');
  }
};
