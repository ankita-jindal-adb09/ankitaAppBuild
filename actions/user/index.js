/*
 * Adobe App Builder Database CRUD Action
 */

const { Core } = require('@adobe/aio-sdk');
const { generateAccessToken } = Core.AuthClient;
const libDb = require('@adobe/aio-lib-db');
const { ObjectId } = require('bson');

// Normalize IMS scopes
function normalizeScopes(scopes) {
    if (Array.isArray(scopes)) {
        return scopes;
    }

    if (typeof scopes !== 'string' || !scopes.trim()) {
        return [];
    }

    const value = scopes.trim();

    if (value.startsWith('[')) {
        const parsed = JSON.parse(value);

        if (!Array.isArray(parsed)) {
            throw new Error('IMS scopes must be an array');
        }

        return parsed;
    }

    return value
        .split(',')
        .map(scope => scope.trim())
        .filter(Boolean);
}

// Standard API response
function response(statusCode, body) {
    return {
        statusCode,
        body
    };
}

// Validate JSON object
function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    );
}

// Convert string _id to ObjectId
function normalizeFilter(filter = {}) {
    const result = { ...filter };

    if (typeof result._id === 'string') {
        if (!ObjectId.isValid(result._id)) {
            throw new Error('Invalid document ID');
        }

        result._id = new ObjectId(result._id);
    }

    return result;
}

// Main Runtime Action
async function main(params) {
    const logger = Core.Logger('main', {
        level: params.LOG_LEVEL || 'info'
    });

    let client;

    try {
        const operation = String(
            params.operation || ''
        ).toLowerCase();

        const collectionName = params.collection;

        // Supported CRUD operations
        const allowedOperations = [
            'create',
            'read',
            'readone',
            'readall',
            'update',
            'delete'
        ];

        if (!allowedOperations.includes(operation)) {
            return response(400, {
                error: 'Invalid operation',
                allowedOperations
            });
        }

        // Allowed database collections
        const allowedCollections = [
            'users',
            'products'
        ];

        if (!allowedCollections.includes(collectionName)) {
            return response(400, {
                error: 'Invalid collection',
                allowedCollections
            });
        }

        // Validate document data
        if (
            ['create', 'update'].includes(operation) &&
            !isObject(params.data)
        ) {
            return response(400, {
                error: 'data must be a JSON object'
            });
        }

        // Validate filter
        if (
            params.filter !== undefined &&
            !isObject(params.filter)
        ) {
            return response(400, {
                error: 'filter must be a JSON object'
            });
        }

        const filter = normalizeFilter(
            params.filter || {}
        );

        // Prevent update/delete without filter
        if (
            ['update', 'delete', 'readone'].includes(operation) &&
            Object.keys(filter).length === 0
        ) {
            return response(400, {
                error: 'A document filter is required'
            });
        }

        // IMS credentials
        const ims = params.__ims_oauth_s2s || {};

        const authParams = {
            clientId:
                ims.client_id ||
                params.IMS_OAUTH_S2S_CLIENT_ID,

            clientSecret:
                ims.client_secret ||
                params.IMS_OAUTH_S2S_CLIENT_SECRET,

            orgId:
                ims.org_id ||
                params.IMS_OAUTH_S2S_ORG_ID,

            scopes: normalizeScopes(
                ims.scopes ||
                params.IMS_OAUTH_S2S_SCOPES
            )
        };

        // Validate credentials
        if (
            !authParams.clientId ||
            !authParams.clientSecret ||
            !authParams.orgId ||
            !authParams.scopes.length
        ) {
            throw new Error(
                'IMS OAuth credentials are missing or incomplete'
            );
        }

        logger.info('Generating IMS access token');

        const token = await generateAccessToken(
            authParams
        );

        if (!token || !token.access_token) {
            throw new Error(
                'IMS token generation failed'
            );
        }

        logger.info('Connecting to database');

        // Initialize database
        const db = await libDb.init({
            token: token.access_token,
            region: params.DB_REGION || 'apac'
        });

        // Connect to database
        client = await db.connect();

        logger.info('Database connected successfully');

        // Select collection dynamically
        const collection = await client.collection(
            collectionName
        );

        logger.info(
            `Collection selected: ${collectionName}`
        );

        // CRUD Operations
        switch (operation) {

            // CREATE
            case 'create': {
                const data = { ...params.data };

                if (
                    Object.keys(data).length === 0 ||
                    Object.keys(data).some(
                        key =>
                            key.startsWith('$') ||
                            key.includes('.')
                    )
                ) {
                    return response(400, {
                        error: 'Provide valid document fields'
                    });
                }

                // Prevent overriding database ID
                delete data._id;

                const document = {
                    ...data,
                    createdAt: new Date().toISOString()
                };

                const result = await collection.insertOne(
                    document
                );

                logger.info('Document created successfully');

                return response(201, {
                    message: 'Document created successfully',
                    insertedId: String(result.insertedId)
                });
            }

            // READ ONE
            case 'readone': {
                const document = await collection.findOne(
                    filter
                );

                if (!document) {
                    return response(404, {
                        error: 'Document not found'
                    });
                }

                return response(200, {
                    message: 'Document retrieved successfully',
                    data: document
                });
            }

            // READ ALL
            case 'read':
            case 'readall': {
                const limit = Math.min(
                    Math.max(
                        Number(params.limit) || 20,
                        1
                    ),
                    100
                );

                const cursor = await collection.find(
                    filter
                );

                const documents = await cursor
                    .limit(limit)
                    .toArray();

                return response(200, {
                    message: 'Documents retrieved successfully',
                    count: documents.length,
                    data: documents
                });
            }

            // UPDATE
            case 'update': {
                const changes = {
                    ...params.data
                };

                // Protect system fields
                delete changes._id;
                delete changes.createdAt;

                if (
                    Object.keys(changes).length === 0 ||
                    Object.keys(changes).some(
                        key =>
                            key.startsWith('$') ||
                            key.includes('.')
                    )
                ) {
                    return response(400, {
                        error: 'No valid fields provided for update'
                    });
                }

                changes.updatedAt =
                    new Date().toISOString();

                const result = await collection.updateOne(
                    filter,
                    {
                        $set: changes
                    }
                );

                if (!result.matchedCount) {
                    return response(404, {
                        error: 'Document not found'
                    });
                }

                logger.info('Document updated successfully');

                return response(200, {
                    message: 'Document updated successfully',
                    matchedCount: result.matchedCount,
                    modifiedCount: result.modifiedCount
                });
            }

            // DELETE
            case 'delete': {
                const result = await collection.deleteOne(
                    filter
                );

                if (!result.deletedCount) {
                    return response(404, {
                        error: 'Document not found'
                    });
                }

                logger.info('Document deleted successfully');

                return response(200, {
                    message: 'Document deleted successfully',
                    deletedCount: result.deletedCount
                });
            }

            default:
                return response(400, {
                    error: 'Unsupported operation'
                });
        }

    } catch (error) {
        logger.error(
            'Database operation failed: ' +
            error.message
        );

        logger.error(
            error.stack || ''
        );

        return response(500, {
            error: 'Database operation failed'
        });

    } finally {
        // Close database connection
        if (client) {
            try {
                await client.close();

                logger.info(
                    'Database connection closed'
                );

            } catch (error) {
                logger.error(
                    'Database close failed: ' +
                    error.message
                );
            }
        }
    }
}

exports.main = main;