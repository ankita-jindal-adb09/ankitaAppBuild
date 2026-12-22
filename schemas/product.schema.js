'use strict';

const productSchema = {
    productId: {
        type: 'string',
        required: true,
        unique: true,
        min: 3,
        max: 40,
        pattern: '^[A-Z0-9_-]+$'
    },

    name: {
        type: 'string',
        required: true,
        min: 2,
        max: 150
    },

    description: {
        type: 'string',
        required: true,
        min: 10,
        max: 5000
    },

    price: {
        type: 'number',
        required: true,
        min: 0
    },

    category: {
        type: 'string',
        required: true,
        min: 2,
        max: 100
    },

    brand: {
        type: 'string',
        required: false,
        max: 100
    },

    stock: {
        type: 'number',
        required: true,
        min: 0,
        integer: true
    },

    imageUrl: {
        type: 'string',
        required: false,
        max: 2048,
        pattern: '^(https://|/).*$'
    },

    isActive: {
        type: 'boolean',
        required: true,
        default: true
    },

    createdAt: {
        type: 'string',
        required: true
    },

    updatedAt: {
        type: 'string',
        required: true
    }
};

module.exports = {
    productSchema
};