'use strict';

const userSchema = {
  name: {
    type: 'string',
    required: true,
    min: 2,
    max: 100
  },

  email: {
    type: 'string',
    required: true,
    unique: true,
    max: 254,
    pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$'
  },

  passwordHash: {
    type: 'string',
    required: true,
    pattern: '^\\$2[aby]\\$\\d{2}\\$[./A-Za-z0-9]{53}$'
  },

  role: {
    type: 'string',
    required: true,
    default: 'customer',
    enum: ['customer', 'admin']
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
  userSchema
};
