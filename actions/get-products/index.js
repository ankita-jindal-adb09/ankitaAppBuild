const {
  authenticateRequest,
} = require('../utils/auth');
const {
  jsonResponse,
} = require('../utils/response');
const {
  listProducts,
} = require('../services/productService');

async function main(params) {
  try {
    await authenticateRequest(params);

    const result = await listProducts(params, params);

    return jsonResponse(200, {
      success: true,
      ...result,
    });
  } catch (error) {
    if (error.statusCode === 401) {
      return jsonResponse(401, {
        success: false,
        message: error.message,
      });
    }

    console.error('Product listing failed:', error.message);

    return jsonResponse(500, {
      success: false,
      message: 'Unable to retrieve products',
    });
  }
}

exports.main = main;