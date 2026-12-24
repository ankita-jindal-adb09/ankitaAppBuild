function getRequestBody(params) {
  const body = params.__ow_body;

  if (body === undefined || body === null) {
    return params;
  }

  if (typeof body === 'object' && !Array.isArray(body)) {
    return body;
  }

  if (typeof body === 'string') {
    const candidates = [
      body,
      Buffer.from(body, 'base64').toString('utf8'),
    ];
    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate);
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch {
        continue;
      }
    }
    throw new Error('Invalid JSON request body');
  }

  throw new Error('Unsupported request body');
}

function getBearerToken(params) {
  const headers = params.__ow_headers || {};

  const authorization =
    headers.authorization || headers.Authorization || '';

  const match = /^Bearer\s+(\S+)$/i.exec(authorization);

  return match ? match[1] : null;
}

module.exports = {
  getRequestBody,
  getBearerToken,
};