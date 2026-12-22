/*
 * Dashboard action
 *
 * GET (or POST) with `Authorization: Bearer <JWT>`
 * Verifies the JWT issued by the login action (signed with JWT_SECRET) and
 * returns the logged-in user's profile.
 */

const { Core } = require('@adobe/aio-sdk');
const { ObjectId } = require('bson');

const {
  errorResponse,
  stringParameters,
  getBearerToken,
  verifyUserToken,
  connectDatabase,
  closeDatabase,
  findOneOrNull
} = require('../utils');

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*'
};

const JWT_ERROR_NAMES = ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'];

async function main(params) {
  const logger = Core.Logger('dashboard', {
    level: params.LOG_LEVEL || 'info'
  });

  let client;

  try {
    logger.debug(stringParameters(params));

    const method = String(params.__ow_method || 'get').toUpperCase();

    if (method !== 'GET' && method !== 'POST') {
      return errorResponse(405, 'Only GET and POST requests are allowed', logger);
    }

    const token = getBearerToken(params);

    if (!token) {
      return errorResponse(401, 'Authentication required', logger);
    }

    let payload;

    try {
      payload = verifyUserToken(token, params.JWT_SECRET);
    } catch (error) {
      // Bad/expired token is the caller's problem; a bad secret is ours
      if (JWT_ERROR_NAMES.includes(error.name)) {
        return errorResponse(401, 'Invalid or expired token', logger);
      }

      throw error;
    }

    if (!ObjectId.isValid(payload.sub)) {
      return errorResponse(401, 'Invalid or expired token', logger);
    }

    client = await connectDatabase(params);
    const users = await client.collection('users');

    const user = await findOneOrNull(users, { _id: new ObjectId(payload.sub) });

    if (!user || user.isActive === false) {
      return errorResponse(401, 'Invalid or expired token', logger);
    }

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: {
        message: 'Dashboard loaded',
        user: {
          _id: String(user._id),
          username: user.username,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role
        }
      }
    };
  } catch (error) {
    logger.error(`Dashboard failed: ${error.message}`);
    return errorResponse(500, 'Failed to load dashboard', logger);
  } finally {
    try {
      await closeDatabase(client);
    } catch (closeError) {
      logger.error(`Failed to close database connection: ${closeError.message}`);
    }
  }
}

exports.main = main;
