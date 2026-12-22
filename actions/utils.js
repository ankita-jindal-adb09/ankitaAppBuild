const { Core } = require('@adobe/aio-sdk');
const libDb = require('@adobe/aio-lib-db');
const jwt = require('jsonwebtoken');

// ============================================================
// EXISTING ADOBE APP BUILDER UTILITIES
// ============================================================

/**
 * Returns a log-ready string of action parameters.
 * Redacts known credentials and sensitive fields.
 */
function stringParameters(params) {
    const copy = { ...params };

    if (params.__ims_oauth_s2s) {
        copy.__ims_oauth_s2s = {
            ...params.__ims_oauth_s2s,
            client_secret: '<hidden>'
        };
    }

    if (params.__ow_headers) {
        copy.__ow_headers = {
            ...params.__ow_headers
        };

        if (copy.__ow_headers.authorization) {
            copy.__ow_headers.authorization = '<hidden>';
        }
    }

    // Never log customer passwords or tokens.
    for (const key of [
        'password',
        'passwordHash',
        'token',
        'accessToken',
        'refreshToken',
        'JWT_SECRET'
    ]) {
        if (Object.prototype.hasOwnProperty.call(copy, key)) {
            copy[key] = '<hidden>';
        }
    }

    return JSON.stringify(copy);
}

/**
 * Returns missing keys from an object.
 */
function getMissingKeys(obj, required) {
    return required.filter(key => {
        const parts = key.split('.');
        const last = parts.pop();

        const parent = parts.reduce(
            (current, part) =>
                current != null && typeof current === 'object'
                    ? current[part]
                    : undefined,
            obj
        );

        return (
            parent == null ||
            parent[last] === undefined ||
            parent[last] === ''
        );
    });
}

/**
 * Validates required request parameters and headers.
 */
function checkMissingRequestInputs(
    params,
    requiredParams = [],
    requiredHeaders = []
) {
    let errorMessage = null;

    const headers = requiredHeaders.map(h => h.toLowerCase());

    const missingHeaders = getMissingKeys(
        params.__ow_headers || {},
        headers
    );

    if (missingHeaders.length > 0) {
        errorMessage = `missing header(s) '${missingHeaders}'`;
    }

    const missingParams = getMissingKeys(params, requiredParams);

    if (missingParams.length > 0) {
        errorMessage = errorMessage
            ? `${errorMessage} and `
            : '';

        errorMessage += `missing parameter(s) '${missingParams}'`;
    }

    return errorMessage;
}

/**
 * Extracts a bearer token from request headers.
 */
function getBearerToken(params) {
    const authorization = params.__ow_headers?.authorization;

    if (
        typeof authorization === 'string' &&
        authorization.startsWith('Bearer ')
    ) {
        return authorization.substring('Bearer '.length);
    }

    return undefined;
}

/**
 * Returns an error response.
 * Preserves the original Adobe App Builder response structure.
 */
function errorResponse(statusCode, message, logger) {
    if (logger && typeof logger.info === 'function') {
        logger.info(`${statusCode}: ${message}`);
    }

    return {
        error: {
            statusCode,
            body: {
                error: message
            }
        }
    };
}

// ============================================================
// ADOBE IMS AUTHENTICATION UTILITIES
// ============================================================

/**
 * Normalize IMS scopes.
 *
 * Supports:
 * - JavaScript arrays
 * - JSON array strings
 * - Comma-separated strings
 */
function normalizeScopes(scopes) {
    let values;

    if (Array.isArray(scopes)) {
        values = scopes;
    } else if (typeof scopes === 'string') {
        const value = scopes.trim();

        if (!value) {
            return [];
        }

        if (value.startsWith('[')) {
            values = JSON.parse(value);

            if (!Array.isArray(values)) {
                throw new Error('Invalid IMS scopes format');
            }
        } else {
            values = value.split(',');
        }
    } else {
        return [];
    }

    if (!values.every(scope => typeof scope === 'string')) {
        throw new Error('IMS scopes must contain strings');
    }

    return values
        .map(scope => scope.trim())
        .filter(Boolean);
}

/**
 * Extract IMS credentials injected by Adobe Runtime.
 */
function getImsCredentials(params) {
    const ims = params.__ims_oauth_s2s;

    if (!ims || typeof ims !== 'object') {
        throw new Error('IMS OAuth credentials are missing');
    }

    const credentials = {
        clientId: ims.client_id,
        clientSecret: ims.client_secret,
        orgId: ims.org_id,
        scopes: normalizeScopes(ims.scopes)
    };

    if (
        !credentials.clientId ||
        !credentials.clientSecret ||
        !credentials.orgId ||
        credentials.scopes.length === 0
    ) {
        throw new Error('Incomplete IMS OAuth credentials');
    }

    return credentials;
}

/**
 * Generate Adobe IMS access token.
 *
 * Used for Adobe services, not customer authentication.
 */
async function generateImsToken(params) {
    const credentials = getImsCredentials(params);

    const result = await Core.AuthClient.generateAccessToken(
        credentials
    );

    if (!result || !result.access_token) {
        throw new Error('IMS access token generation failed');
    }

    return result.access_token;
}

// ============================================================
// DATABASE UTILITIES
// ============================================================

/**
 * Connect to Adobe App Builder Database Storage.
 */
async function connectDatabase(params) {
    const accessToken = await generateImsToken(params);

    const db = await libDb.init({
        token: accessToken,
        region: 'apac'
    });

    return db.connect();
}

/**
 * Close database connection.
 */
async function closeDatabase(client) {
    if (client) {
        await client.close();
    }
}

/**
 * aio-lib-db's findOne throws a DbError ("Document not found") when
 * nothing matches instead of returning null.
 */
async function findOneOrNull(collection, filter) {
    try {
        return await collection.findOne(filter);
    } catch (error) {
        if (error.name === 'DbError' && /not found/i.test(error.message)) {
            return null;
        }

        throw error;
    }
}

// ============================================================
// REQUEST PARSING UTILITIES
// ============================================================

/**
 * Web actions put a JSON body's fields on params. Also accept a raw
 * string body (e.g. when the content type was not application/json).
 */
function getInput(params) {
    if (typeof params.__ow_body === 'string' && params.__ow_body) {
        try {
            const raw = Buffer.from(params.__ow_body, 'base64').toString('utf8');
            return { ...params, ...JSON.parse(raw) };
        } catch (e) {
            try {
                return { ...params, ...JSON.parse(params.__ow_body) };
            } catch (e2) {
                return params;
            }
        }
    }

    return params;
}

// ============================================================
// CUSTOMER JWT AUTHENTICATION UTILITIES
// ============================================================

/**
 * Validate the customer JWT signing secret.
 */
function validateJwtSecret(secret) {
    if (
        typeof secret !== 'string' ||
        Buffer.byteLength(secret, 'utf8') < 32
    ) {
        throw new Error(
            'JWT signing secret must contain at least 32 bytes'
        );
    }
}

/**
 * Generate a signed customer JWT.
 *
 * Pass a server-side secret explicitly.
 * Never expose it to frontend code.
 */
function generateUserToken(user, secret) {
    validateJwtSecret(secret);

    const userId = user?._id ?? user?.id;

    if (userId == null || String(userId).length === 0) {
        throw new Error('A valid user ID is required');
    }

    return jwt.sign(
        {
            sub: String(userId)
        },
        secret,
        {
            algorithm: 'HS256',
            expiresIn: '1h',
            issuer: 'secure-ecommerce-abhay',
            audience: 'secure-ecommerce-customers'
        }
    );
}

/**
 * Verify a customer JWT.
 *
 * Checks:
 * - Signature
 * - Expiration
 * - Issuer
 * - Audience
 * - Allowed algorithm
 */
function verifyUserToken(token, secret) {
    validateJwtSecret(secret);

    if (typeof token !== 'string' || !token.trim()) {
        throw new Error('JWT token is required');
    }

    const payload = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: 'secure-ecommerce-abhay',
        audience: 'secure-ecommerce-customers'
    });

    if (
        !payload ||
        typeof payload !== 'object' ||
        typeof payload.sub !== 'string' ||
        !payload.sub
    ) {
        throw new Error('Invalid JWT subject');
    }

    return payload;
}

// ============================================================
// EXPORT ALL UTILITIES
// ============================================================

module.exports = {
    // Existing utilities
    errorResponse,
    getBearerToken,
    stringParameters,
    checkMissingRequestInputs,

    // Adobe IMS authentication
    normalizeScopes,
    getImsCredentials,
    generateImsToken,

    // Database
    connectDatabase,
    closeDatabase,
    findOneOrNull,

    // Request parsing
    getInput,

    // Customer JWT authentication
    generateUserToken,
    verifyUserToken
};