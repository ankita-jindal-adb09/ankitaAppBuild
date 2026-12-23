'use strict';

const { Core } = require('@adobe/aio-sdk');

// Database connection utilities
const {
    connectDatabase,
    closeDatabase
} = require('../utils');

// Document validation
const {
    validateDocument
} = require('../generic/validators');

// Product schema
const {
    productSchema
} = require('../../schemas/product.schema');

// Customer JWT check (same token the dashboard already sends)
const {
    authenticateRequest
} = require('../utils/auth');

async function main(params) {

    const logger = Core.Logger('products', {
        level: params.LOG_LEVEL || 'info'
    });

    let client;

    const response = (statusCode, body) => ({
        statusCode,
        body
    });

    const normalizeProductId = (value) =>
        typeof value === 'string'
            ? value.trim().toUpperCase()
            : '';

    try {

        const operation = params.operation;

        const allowedOperations = [
            'create',
            'list',
            'get',
            'update',
            'delete'
        ];

        if (!allowedOperations.includes(operation)) {
            return response(400, {
                error: 'Invalid operation',
                allowedOperations
            });
        }

        // Any signed-in user can read; only admins can change products
        const user = await authenticateRequest(params);

        if (
            ['create', 'update', 'delete'].includes(operation) &&
            user.role !== 'admin'
        ) {
            return response(403, {
                error: 'Administrator access required'
            });
        }

        // Validate productId before connecting for relevant operations
        const productId = normalizeProductId(params.productId);

        if (
            ['get', 'update', 'delete'].includes(operation) &&
            !productId
        ) {
            return response(400, {
                error: 'productId is required'
            });
        }

        // Connect to Adobe App Builder Database Storage
        client = await connectDatabase(params);

        const products = await client.collection('products');

        // ==========================================
        // CREATE PRODUCT
        // ==========================================

        if (operation === 'create') {

            const now = new Date().toISOString();

            const product = {
                productId,
                name: typeof params.name === 'string'
                    ? params.name.trim()
                    : params.name,
                description: typeof params.description === 'string'
                    ? params.description.trim()
                    : params.description,
                price: params.price,
                category: typeof params.category === 'string'
                    ? params.category.trim()
                    : params.category,
                brand: typeof params.brand === 'string'
                    ? params.brand.trim()
                    : (params.brand ?? ''),
                stock: params.stock,
                // Optional: left out entirely when blank (schema rejects '')
                ...(typeof params.imageUrl === 'string' && params.imageUrl.trim()
                    ? { imageUrl: params.imageUrl.trim() }
                    : {}),
                isActive: true,
                createdAt: now,
                updatedAt: now
            };

            // Validate product against schema
            const validation = validateDocument(
                productSchema,
                product
            );

            if (!validation.valid) {
                return response(400, {
                    error: 'Product validation failed',
                    errors: validation.errors
                });
            }

            // Check duplicate productId
            const existing = await products
                .find({ productId })
                .limit(1)
                .toArray();

            if (existing.length > 0) {
                return response(409, {
                    error: 'Product productId already exists'
                });
            }

            const result = await products.insertOne(
                validation.data
            );

            return response(201, {
                message: 'Product created successfully',
                productId,
                insertedId: String(result.insertedId)
            });
        }

        // ==========================================
        // LIST PRODUCTS
        // ==========================================

        if (operation === 'list') {

            const page = params.page === undefined
                ? 1
                : Number(params.page);

            const limit = params.limit === undefined
                ? 10
                : Number(params.limit);

            if (
                !Number.isSafeInteger(page) ||
                page < 1 ||
                !Number.isSafeInteger(limit) ||
                limit < 1 ||
                limit > 100 ||
                !Number.isSafeInteger((page - 1) * limit)
            ) {
                return response(400, {
                    error: 'Invalid pagination',
                    message: 'Page must be >= 1 and limit must be between 1 and 100'
                });
            }

            const results = await products
                .find({ isActive: true })
                .sort({ name: 1, _id: 1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .toArray();

            return response(200, {
                message: 'Products fetched successfully',
                page,
                limit,
                count: results.length,
                products: results
            });
        }

        // ==========================================
        // GET PRODUCT BY productId
        // ==========================================

        if (operation === 'get') {

            const results = await products
                .find({ productId })
                .limit(1)
                .toArray();

            if (results.length === 0) {
                return response(404, {
                    error: 'Product not found'
                });
            }

            return response(200, {
                message: 'Product fetched successfully',
                product: results[0]
            });
        }

        // ==========================================
        // UPDATE PRODUCT BY productId
        // ==========================================

        if (operation === 'update') {

            const allowedFields = [
                'name',
                'description',
                'price',
                'category',
                'brand',
                'stock',
                'imageUrl',
                'isActive'
            ];

            const updates = {};

            for (const field of allowedFields) {
                if (params[field] !== undefined) {
                    updates[field] = params[field];
                }
            }

            if (Object.keys(updates).length === 0) {
                return response(400, {
                    error: 'No valid update fields supplied'
                });
            }

            // Fetch existing product
            const existing = await products
                .find({ productId })
                .limit(1)
                .toArray();

            if (existing.length === 0) {
                return response(404, {
                    error: 'Product not found'
                });
            }

            // Normalize string fields
            const stringFields = [
                'name',
                'description',
                'category',
                'brand',
                'imageUrl'
            ];

            for (const field of stringFields) {
                if (typeof updates[field] === 'string') {
                    updates[field] = updates[field].trim();
                }
            }

            const now = new Date().toISOString();

            // Merge existing document with updates
            const candidate = {
                ...existing[0],
                ...updates,
                updatedAt: now
            };

            // Remove MongoDB internal identifier before validation
            delete candidate._id;

            const validation = validateDocument(
                productSchema,
                candidate
            );

            if (!validation.valid) {
                return response(400, {
                    error: 'Product validation failed',
                    errors: validation.errors
                });
            }

            // Use validated values for database update
            const validatedUpdates = {};

            for (const field of allowedFields) {
                if (updates[field] !== undefined) {
                    validatedUpdates[field] = validation.data[field];
                }
            }

            validatedUpdates.updatedAt = now;

            const result = await products.updateOne(
                { productId },
                {
                    $set: validatedUpdates
                }
            );

            if (result.matchedCount === 0) {
                return response(404, {
                    error: 'Product not found'
                });
            }

            return response(200, {
                message: 'Product updated successfully',
                productId,
                matchedCount: result.matchedCount,
                modifiedCount: result.modifiedCount
            });
        }

        // ==========================================
        // DELETE PRODUCT BY productId
        // ==========================================

        if (operation === 'delete') {

            const result = await products.deleteOne({
                productId
            });

            if (result.deletedCount === 0) {
                return response(404, {
                    error: 'Product not found'
                });
            }

            return response(200, {
                message: 'Product deleted successfully',
                productId,
                deletedCount: result.deletedCount
            });
        }

    } catch (error) {

        if (error.statusCode === 401) {
            return response(401, {
                error: error.message
            });
        }

        logger.error(
            'Product operation failed: ' + error.message
        );

        if (error.code === 11000) {
            return response(409, {
                error: 'Product productId already exists'
            });
        }

        return response(500, {
            error: 'Product operation failed'
        });

    } finally {

        if (client) {
            try {
                await closeDatabase(client);
            } catch (error) {
                logger.error(
                    'Failed to close database connection: ' +
                    error.message
                );
            }
        }
    }
}

exports.main = main;