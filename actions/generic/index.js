/*
 * Adobe App Builder - Database Storage Example
 */

const { Core } = require('@adobe/aio-sdk');
const { generateAccessToken } = Core.AuthClient;
const libDb = require('@adobe/aio-lib-db');
const { ObjectId } = require('bson');

const { errorResponse } = require('../utils');

/**
 * Normalize IMS scopes.
 *
 * Supports:
 * 1. JavaScript arrays
 * 2. JSON array strings
 * 3. Comma-separated strings
 */
function normalizeScopes(scopes) {

  // Already an array
  if (Array.isArray(scopes)) {
    return scopes;
  }

  // Invalid or missing scopes
  if (typeof scopes !== 'string') {
    return [];
  }

  const value = scopes.trim();

  if (!value) {
    return [];
  }

  // JSON array format
  if (value.startsWith('[')) {
    const parsed = JSON.parse(value);

    if (!Array.isArray(parsed)) {
      throw new Error('IMS scopes must be an array');
    }

    return parsed;
  }

  // Comma-separated format
  return value
    .split(',')
    .map(scope => scope.trim())
    .filter(Boolean);
}


// Main Adobe I/O Runtime Action
async function main(params) {

  const logger = Core.Logger('main', {
    level: params.LOG_LEVEL || 'info'
  });

  let client;

  try {

    logger.info('Connecting to Adobe App Builder Database');

    // Step 1: Read IMS credentials injected by Adobe Runtime
    const ims = params.__ims_oauth_s2s;

    if (!ims || typeof ims !== 'object') {
      throw new Error('IMS OAuth credentials are missing');
    }

    // Step 2: Map Runtime credential names to SDK names
    const authParams = {
      clientId: ims.client_id,
      clientSecret: ims.client_secret,
      orgId: ims.org_id,
      scopes: normalizeScopes(ims.scopes)
    };

    // Step 3: Validate credential availability
    if (
      !authParams.clientId ||
      !authParams.clientSecret ||
      !authParams.orgId ||
      !authParams.scopes.length
    ) {
      throw new Error('Incomplete IMS OAuth credentials');
    }

    // Log only credential availability
    logger.info('IMS credential diagnostics:');

    logger.info(JSON.stringify({
      hasClientId: !!authParams.clientId,
      hasClientSecret: !!authParams.clientSecret,
      hasOrgId: !!authParams.orgId,
      hasScopes: authParams.scopes.length > 0,
      scopesType: Array.isArray(authParams.scopes)
        ? 'array'
        : typeof authParams.scopes
    }));

    // Step 4: Generate IMS Access Token
    logger.info('Generating IMS access token');

    const token = await generateAccessToken(authParams);

    if (!token || !token.access_token) {
      throw new Error('IMS access token generation failed');
    }

    logger.info('IMS access token generated successfully');

    // Step 5: Initialize Database
    const db = await libDb.init({
      token: token.access_token,
      region: 'apac'
    });

    logger.info('Database initialized successfully');

    // Step 6: Connect to Database
    client = await db.connect();

    logger.info('Database connected successfully');

    // Step 7: Access users collection
    const collection = await client.collection('users');

    logger.info('Users collection accessed successfully');

    // Step 8: Insert sample document
    const user = {
      name: 'Ankita',
      role: 'Senior Developer',
      technology: 'Adobe App Builder',
      createdAt: new Date().toISOString()
    };

    const insertResult = await collection.insertOne(user);

    logger.info('Document inserted successfully');

    // Step 9: Retrieve inserted document
    const insertedId = insertResult.insertedId;

    const savedUser = await collection.findOne({
      _id: typeof insertedId === 'string'
        ? new ObjectId(insertedId)
        : insertedId
    });

    logger.info('Document retrieved successfully');

    // Step 10: Return response
    return {
      statusCode: 200,
      body: {
        message: 'Database operation successful',
        insertedId: String(insertedId),
        data: savedUser
      }
    };

  } catch (error) {

    if (error.name === 'DbError') {
      logger.error('Database error: ' + error.message);
    } else {
      logger.error('Runtime error: ' + error.message);
    }

    return errorResponse(
      500,
      'Database operation failed',
      logger
    );

  } finally {

    // Always close database connection
    if (client) {
      try {
        await client.close();
        logger.info('Database connection closed');
      } catch (closeError) {
        logger.error(
          'Failed to close database connection: ' +
          closeError.message
        );
      }
    }
  }
}

exports.main = main;