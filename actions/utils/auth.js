const jwt = require('jsonwebtoken');
const { ObjectId } = require('bson');

const { verifyToken } = require('../services/tokenService');

const { getBearerToken } = require('./request');

const { findUserById } = require('../repositories/userRepository');

// Explicit file name: `../utils` alone is ambiguous with this directory
const {
  verifyUserToken,
  connectDatabase,
  closeDatabase,
  findOneOrNull,
} = require('../utils.js');

// Issuer of tokens created by the GraphQL login (services/tokenService)
const GRAPHQL_TOKEN_ISSUER = 'adobe-auth-app';

const JWT_ERROR_NAMES = [
  'JsonWebTokenError',
  'TokenExpiredError',
  'NotBeforeError',
];

function unauthorized(message) {
  const error = new Error(message);
  error.statusCode = 401;
  return error;
}

// Token from the GraphQL login: `sub` is the user's `id` (UUID)
async function authenticateGraphqlToken(params, token) {
  let payload;

  try {
    payload = verifyToken(params, token);
  } catch {
    throw unauthorized('Invalid or expired token');
  }

  const user = await findUserById(params, payload.sub);

  if (!user) {
    throw unauthorized('User not found');
  }

  return user;
}

// Token from the login action: `sub` is the user's `_id` in `users`
async function authenticateLoginToken(params, token) {
  let payload;

  try {
    payload = verifyUserToken(token, params.JWT_SECRET);
  } catch (error) {
    // A bad/expired token is the caller's problem; a bad secret is ours
    if (JWT_ERROR_NAMES.includes(error.name)) {
      throw unauthorized('Invalid or expired token');
    }

    throw error;
  }

  if (!ObjectId.isValid(payload.sub)) {
    throw unauthorized('Invalid or expired token');
  }

  let client;

  try {
    client = await connectDatabase(params);
    const users = await client.collection('users');

    const user = await findOneOrNull(users, { _id: new ObjectId(payload.sub) });

    if (!user || user.isActive === false) {
      throw unauthorized('User not found');
    }

    return user;
  } finally {
    await closeDatabase(client);
  }
}

/**
 * Accepts the JWT from either login (GraphQL login or the login action),
 * both signed with JWT_SECRET.
 */
async function authenticateRequest(params) {
  const token = getBearerToken(params);

  if (!token) {
    throw unauthorized('Authentication token required');
  }

  const claims = jwt.decode(token);

  if (!claims || typeof claims !== 'object') {
    throw unauthorized('Invalid or expired token');
  }

  return claims.iss === GRAPHQL_TOKEN_ISSUER
    ? authenticateGraphqlToken(params, token)
    : authenticateLoginToken(params, token);
}

module.exports = {
  authenticateRequest,
};
