const { graphql } = require('graphql');
const schema = require('./schema');
const { createResolvers } = require('./resolvers');
const { getRequestBody } = require('../utils/request');
const { jsonResponse } = require('../utils/response');

async function main(params) {
  try {
    const method = String(params.__ow_method || '').toUpperCase();

    if (method === 'OPTIONS') {
      return {
        statusCode: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400',
        },
      };
    }

    if (method && method !== 'POST') {
      return jsonResponse(405, { errors: [{ message: 'Only POST requests are allowed' }] });
    }

    let body;
    try {
      body = getRequestBody(params);
    } catch (error) {
      return jsonResponse(400, { errors: [{ message: error.message }] });
    }

    if (typeof body.query !== 'string' || !body.query.trim() || body.query.length > 4000) {
      return jsonResponse(400, { errors: [{ message: 'A valid GraphQL query is required' }] });
    }

    const result = await graphql({
      schema,
      source: body.query,
      rootValue: createResolvers(params),
      variableValues: body.variables || {},
      operationName: body.operationName,
    });

    return jsonResponse(result.errors ? 400 : 200, result);
  } catch (error) {
    console.error('GraphQL error:', error.message);
    return jsonResponse(500, { errors: [{ message: 'Internal server error' }] });
  }
}

exports.main = main;
