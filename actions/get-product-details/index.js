const {
  authenticateRequest,
} = require('../utils/auth');
const {
  jsonResponse,
} = require('../utils/response');
const {
  getDetails,
} = require('../services/productService');

async function main(params) {
  try {
    await authenticateRequest(params);

    const id = params.id;

    if (
      typeof id !== 'string' ||
      id.length < 1 ||
      id.length > 100
    ) {
      return jsonResponse(400, {
        success: false,
        message: 'Valid product ID is required',
      });
    }

    const product = await getDetails(params, id);

    if (!product) {
      return jsonResponse(404, {
        success: false,
        message: 'Product not found',
      });
    }

    return jsonResponse(200, {
      success: true,
      product,
    });
  } catch (error) {
    if (error.statusCode === 401) {
      return jsonResponse(401, {
        success: false,
        message: error.message,
      });
    }

    console.error('Product details failed:', error.message);

    return jsonResponse(500, {
      success: false,
      message: 'Unable to retrieve product details',
    });
  }
}

exports.main = main;