const recent = new Map();
const minute = 60_000;
let senderId;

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
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(fields.email) ? fields : null;
}

async function postToAgentMail(path, data, signal) {
  const response = await fetch('https://api.agentmail.to/v0/inboxes' + path, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + process.env.AGENTMAIL_API_KEY,
      'Content-Type': 'application/json'
    },
    redirect: 'error',
    signal,
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    // Avoid logging the request, error body or any contact details.
    console.warn(path ? 'AgentMail send failed' : 'AgentMail inbox failed', response.status);
    throw new Error('Delivery unavailable');
  }
  return response.json();
}

async function sendContact(fields, recipient) {
  const signal = AbortSignal.timeout(20000);
  if (!senderId) {
    // AgentMail reuses this inbox across cold starts via its idempotent client ID.
    const inbox = await postToAgentMail('', {
      client_id: 'parth-portfolio-contact',
      display_name: 'Parth Aggarwal Portfolio'
    }, signal);
    if (!inbox.inbox_id) throw new Error('Missing sender');
    senderId = inbox.inbox_id;
  }
  const result = await postToAgentMail('/' + encodeURIComponent(senderId) + '/messages/send', {
    to: [recipient],
    reply_to: [fields.email],
    subject: 'Portfolio · ' + fields.subject,
    text: [
      'Name: ' + fields.name,
      'Email: ' + fields.email,
      'Subject: ' + fields.subject,
      '',
      fields.message
    ].join('\n')
  }, signal);
  if (!result.message_id) throw new Error('Missing delivery confirmation');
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
  if (!recipient || !process.env.AGENTMAIL_API_KEY) return reject(503, 'unavailable');
  try {
    await sendContact(fields, recipient);
    return response.status(200).json({sent: true});
  } catch (error) {
    console.warn('Contact provider request failed', error.name);
    return reject(502, 'unavailable');
  }
};
