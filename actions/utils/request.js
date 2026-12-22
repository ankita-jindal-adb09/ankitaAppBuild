function getRequestBody(params) {
  const body = params.__ow_body;

  if (body === undefined || body === null) {
    return params;
  }

  if (typeof body === 'object' && !Array.isArray(body)) {
    return body;
  }

  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);

      if (
        parsed === null ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        throw new Error('Invalid JSON object');
      }

      return parsed;
    } catch {
      throw new Error('Invalid JSON request body');
    }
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