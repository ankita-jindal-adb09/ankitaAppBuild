/*
 * Signup action
 *
 * POST { username, firstName, lastName, email, password }
 * Creates a user in the `users` collection with a bcrypt password hash.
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
  findOneOrNull
} = require('../utils');

const BCRYPT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,30}$/;
const MIN_PASSWORD_LENGTH = 8;
// bcrypt only uses the first 72 bytes of the password
const MAX_PASSWORD_BYTES = 72;

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*'
};

function validate(input) {
  const { username, firstName, lastName, email, password } = input;

  for (const [key, value] of Object.entries({
    username, firstName, lastName, email, password
  })) {
    if (typeof value !== 'string') {
      return `'${key}' must be a string`;
    }
  }

  if (!USERNAME_PATTERN.test(username.trim())) {
    return 'username must be 3-30 characters: letters, numbers, ., _ or -';
  }

  if (firstName.trim().length < 1 || firstName.trim().length > 100) {
    return 'firstName must be 1-100 characters';
  }

  if (lastName.trim().length < 1 || lastName.trim().length > 100) {
    return 'lastName must be 1-100 characters';
  }

  if (email.length > 254 || !EMAIL_PATTERN.test(email.trim())) {
    return 'email is not valid';
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return `password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }

  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return `password must be at most ${MAX_PASSWORD_BYTES} bytes`;
  }

  return null;
}

async function main(params) {
  const logger = Core.Logger('signup', {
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

    const missing = checkMissingRequestInputs(input, [
      'username',
      'firstName',
      'lastName',
      'email',
      'password'
    ]);

    if (missing) {
      return errorResponse(400, missing, logger);
    }

    const validationError = validate(input);

    if (validationError) {
      return errorResponse(400, validationError, logger);
    }

    const username = input.username.trim();
    const email = input.email.trim().toLowerCase();

    client = await connectDatabase(params);
    const users = await client.collection('users');

    const existing = await findOneOrNull(users, {
      $or: [{ email }, { username }]
    });

    if (existing) {
      const field = existing.email === email ? 'email' : 'username';
      return errorResponse(409, `A user with this ${field} already exists`, logger);
    }

    const now = new Date().toISOString();

    const user = {
      username,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email,
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      role: 'user',
      isActive: true,
      createdAt: now,
      updatedAt: now
    };

    const result = await users.insertOne(user);

    logger.info(`User created: ${username}`);

    return {
      statusCode: 201,
      headers: CORS_HEADERS,
      body: {
        message: 'Signup successful',
        user: {
          _id: String(result.insertedId),
          username: user.username,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role
        }
      }
    };
  } catch (error) {
    logger.error(`Signup failed: ${error.message}`);
    return errorResponse(500, 'Signup failed', logger);
  } finally {
    try {
      await closeDatabase(client);
    } catch (closeError) {
      logger.error(`Failed to close database connection: ${closeError.message}`);
    }
  }
}

exports.main = main;
