const jwt = require('jsonwebtoken');

function getSecret(params) {
  if (typeof params.JWT_SECRET !== 'string' || params.JWT_SECRET.length < 32) {
    throw new Error('JWT configuration is invalid');
  }
  return params.JWT_SECRET;
}

function generateToken(params, user) {
  const userId = user.id || user._id?.toString();
  if (!userId) throw new Error('A valid user ID is required');
  return jwt.sign(
    { sub: userId, email: user.email },
    getSecret(params),
    {
      algorithm: 'HS256',
      expiresIn: params.JWT_EXPIRES_IN || '15m',
      issuer: 'adobe-auth-app',
      audience: 'adobe-auth-users',
    }
  );
}

function verifyToken(params, token) {
  return jwt.verify(token, getSecret(params), {
    algorithms: ['HS256'],
    issuer: 'adobe-auth-app',
    audience: 'adobe-auth-users',
  });
}

module.exports = { generateToken, verifyToken };
