const { verifyToken } = require('../services/tokenService');
const { getBearerToken } = require('./request');
const { findUserById } = require('../repositories/userRepository');
const { isAdminEmail } = require('./roles');

function unauthorized(message) {
  const error = new Error(message);
  error.statusCode = 401;
  return error;
}

async function authenticateGraphqlToken(params, token) {
  let payload;
  try {
    payload = verifyToken(params, token);
  } catch (error) {
    if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
      throw unauthorized('Invalid or expired token');
    }
    throw error;
  }
  const user = await findUserById(params, payload.sub);
  if (!user || user.isActive === false) throw unauthorized('User not found');
  if (isAdminEmail(params, user.email)) user.role = 'admin';
  return user;
}

async function authenticateRequest(params) {
  const token = getBearerToken(params);
  if (!token) throw unauthorized('Authentication token required');
  return authenticateGraphqlToken(params, token);
}

module.exports = { authenticateRequest };
