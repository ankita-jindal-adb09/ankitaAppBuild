const { GraphQLError } = require('graphql');
const { registerUser, authenticateUser } = require('../services/userService');
const { generateToken } = require('../services/tokenService');
const { authenticateRequest } = require('../utils/auth');
const { isAdminEmail } = require('../utils/roles');
const { validateSignup, validateLogin } = require('../utils/validation');
const {
  listProducts,
  getDetails,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../services/productService');

function safeUser(user, params) {
  const name = user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim();
  return {
    id: user.id || user._id?.toString(),
    name,
    username: user.username,
    firstName: user.firstName || name.split(' ')[0] || '',
    lastName: user.lastName || name.split(' ').slice(1).join(' ') || '',
    email: user.email,
    role: user.role === 'admin' || isAdminEmail(params, user.email) ? 'admin' : 'customer',
    createdAt: user.createdAt,
  };
}

function authError() {
  return new GraphQLError('Authentication required or session expired', {
    extensions: { code: 'UNAUTHENTICATED' },
  });
}

async function requireUser(params) {
  try {
    return await authenticateRequest(params);
  } catch (error) {
    if (error.statusCode === 401) throw authError();
    throw error;
  }
}

async function requireAdmin(params) {
  const user = await requireUser(params);
  if (user.role !== 'admin') {
    throw new GraphQLError('Administrator permission is required', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
  return user;
}

function createResolvers(params) {
  return {
    signup: async ({ input }) => {
      const errors = validateSignup(input);
      if (errors.length > 0) {
        throw new GraphQLError(errors.join(', '), {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      try {
        const user = await registerUser(params, input);
        return { success: true, message: 'Registration successful', user: safeUser(user, params) };
      } catch (error) {
        if (error.statusCode === 409) {
          throw new GraphQLError('Email or username is already registered', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw error;
      }
    },

    login: async ({ input }) => {
      const errors = validateLogin(input);
      if (errors.length > 0) {
        throw new GraphQLError(errors.join(', '), {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      const user = await authenticateUser(params, input);
      if (!user) {
        throw new GraphQLError('Invalid email or password', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return {
        success: true,
        message: 'Login successful',
        token: generateToken(params, user),
        tokenType: 'Bearer',
        expiresIn: 900,
        user: safeUser(user, params),
      };
    },

    me: async () => safeUser(await requireUser(params), params),

    products: async ({ search = '', category = '', sort = 'name_asc', page = 1, limit = 6 }) => {
      await requireUser(params);
      const result = await listProducts(params, { search, category, sort, page, limit });
      return { items: result.products, pagination: result.pagination };
    },

    product: async ({ id }) => {
      await requireUser(params);
      return getDetails(params, id);
    },

    createProduct: async ({ input }) => {
      await requireAdmin(params);
      const productId = await createProduct(params, input);
      return { success: true, message: 'Product created successfully', productId };
    },

    updateProduct: async ({ input }) => {
      await requireAdmin(params);
      await updateProduct(params, input);
      return { success: true, message: 'Product updated successfully' };
    },

    deleteProduct: async ({ productId }) => {
      await requireAdmin(params);
      await deleteProduct(params, productId);
      return { success: true, message: 'Product deleted successfully' };
    },
  };
}

module.exports = { createResolvers };
