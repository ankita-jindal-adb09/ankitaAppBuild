/*
 * Login action
 *
 * POST { email, password }
 * Verifies the bcrypt password hash and returns a JWT signed with JWT_SECRET.
 */

const { Core } = require('@adobe/aio-sdk');
const bcrypt = require('bcryptjs');

const {
  errorResponse,
  stringParameters,
  checkMissingRequestInputs,
  connectDatabase,
  closeDatabase,
  getInput,
  findOneOrNull,
  generateUserToken
} = require('../utils');

const BCRYPT_ROUNDS = 12;
// bcrypt only uses the first 72 bytes of the password
const MAX_PASSWORD_BYTES = 72;
const INVALID_CREDENTIALS = 'Invalid email or password';

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*'
};

// Compared against when the email is unknown so response time does not
// reveal whether an account exists.
let dummyHash;

function getDummyHash() {
  if (!dummyHash) {
    dummyHash = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);
  }

  return dummyHash;
}

async function main(params) {
  const logger = Core.Logger('login', {
    level: params.LOG_LEVEL || 'info'
  });

  let client;

  try {
    logger.debug(stringParameters(params));

    const method = String(params.__ow_method || 'post').toUpperCase();

    if (method !== 'POST') {
      return errorResponse(405, 'Only POST requests are allowed', logger);
    }

    const input = getInput(params);

    const missing = checkMissingRequestInputs(input, ['email', 'password']);

    if (missing) {
      return errorResponse(400, missing, logger);
    }

    if (typeof input.email !== 'string' || typeof input.password !== 'string') {
      return errorResponse(400, 'email and password must be strings', logger);
    }

    if (Buffer.byteLength(input.password, 'utf8') > MAX_PASSWORD_BYTES) {
      return errorResponse(401, INVALID_CREDENTIALS, logger);
    }

    const email = input.email.trim().toLowerCase();

    client = await connectDatabase(params);
    const users = await client.collection('users');

    const user = await findOneOrNull(users, { email });

    const passwordMatches = await bcrypt.compare(
      input.password,
      user && user.passwordHash ? user.passwordHash : getDummyHash()
    );

    if (!user || !passwordMatches || user.isActive === false) {
      return errorResponse(401, INVALID_CREDENTIALS, logger);
    }

    const token = generateUserToken(user, params.JWT_SECRET);

    logger.info(`User logged in: ${user.username}`);

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: {
        message: 'Login successful',
        token,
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
    logger.error(`Login failed: ${error.message}`);
    return errorResponse(500, 'Login failed', logger);
  } finally {
    try {
      await closeDatabase(client);
    } catch (closeError) {
      logger.error(`Failed to close database connection: ${closeError.message}`);
    }
  }
}

exports.main = main;
