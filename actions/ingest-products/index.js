const {
  authenticateRequest,
} = require('../utils/auth');
const {
  getRequestBody,
} = require('../utils/request');
const {
  jsonResponse,
} = require('../utils/response');
const {
  ingestProducts,
} = require('../services/productService');

async function main(params) {
  try {
    const user = await authenticateRequest(params);

    if (user.role !== 'admin') {
      return jsonResponse(403, {
        success: false,
        message: 'Administrator access required',
      });
    }

    const body = getRequestBody(params);
    const result = await ingestProducts(params, body.products);

    return jsonResponse(201, {
      success: true,
      message: 'Products ingested successfully',
      ...result,
    });
  } catch (error) {
    if (error.statusCode === 401) {
      return jsonResponse(401, {
        success: false,
        message: error.message,
      });
    }

    if (
      error.message === 'Invalid product information' ||
      error.message === 'Provide between 1 and 100 products' ||
      error.message === 'Invalid JSON request body'
    ) {
      return jsonResponse(400, {
        success: false,
        message: error.message,
      });
    }

    console.error('Product ingestion failed:', error.message);

    return jsonResponse(500, {
      success: false,
      message: 'Unable to ingest products',
    });
  }
}

exports.main = main;