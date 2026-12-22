'use strict';

function validateDocument(schema, data) {
    if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data)
    ) {
        return {
            valid: false,
            errors: ['Document must be an object'],
            data: null
        };
    }

    const errors = [];
    const validatedData = {};

    // Reject unexpected fields
    for (const field of Object.keys(data)) {
        if (!Object.prototype.hasOwnProperty.call(schema, field)) {
            errors.push(`${field} is not allowed`);
        }
    }

    for (const [field, rules] of Object.entries(schema)) {
        let value = data[field];

        // Apply default values
        if (
            (value === undefined || value === null) &&
            rules.default !== undefined
        ) {
            value = typeof rules.default === 'function'
                ? rules.default()
                : rules.default;
        }

        // Required field validation
        if (
            rules.required &&
            (
                value === undefined ||
                value === null ||
                value === ''
            )
        ) {
            errors.push(`${field} is required`);
            continue;
        }

        // Skip missing optional fields
        if (value === undefined || value === null) {
            continue;
        }

        // Type validation
        if (
            typeof value !== rules.type ||
            (rules.type === 'number' && !Number.isFinite(value))
        ) {
            errors.push(`${field} must be a valid ${rules.type}`);
            continue;
        }

        // Minimum length or value
        if (rules.min !== undefined) {
            const actual = rules.type === 'string'
                ? value.length
                : value;

            if (actual < rules.min) {
                errors.push(`${field} must be at least ${rules.min}`);
            }
        }

        // Maximum length or value
        if (rules.max !== undefined) {
            const actual = rules.type === 'string'
                ? value.length
                : value;

            if (actual > rules.max) {
                errors.push(`${field} cannot exceed ${rules.max}`);
            }
        }

        // Enum validation
        if (
            Array.isArray(rules.enum) &&
            !rules.enum.includes(value)
        ) {
            errors.push(
                `${field} must be one of: ${rules.enum.join(', ')}`
            );
        }

        // Pattern validation
        if (rules.pattern && rules.type === 'string') {
            const regex = new RegExp(rules.pattern);

            if (!regex.test(value)) {
                errors.push(`${field} has an invalid format`);
            }
        }

        // Integer validation
        if (
            rules.integer &&
            rules.type === 'number' &&
            !Number.isInteger(value)
        ) {
            errors.push(`${field} must be an integer`);
        }

        validatedData[field] = value;
    }

    return {
        valid: errors.length === 0,
        errors,
        data: errors.length === 0 ? validatedData : null
    };
}

module.exports = {
    validateDocument
};