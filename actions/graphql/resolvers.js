const { GraphQLError } = require('graphql');

const {
  registerUser,
  authenticateUser,
} = require('../services/userService');

const {
  generateToken,
} = require('../services/tokenService');

const {
  authenticateRequest,
} = require('../utils/auth');

const {
  validateSignup,
  validateLogin,
} = require('../utils/validation');

const {
  listProducts,
  getDetails,
} = require('../services/productService');

function safeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'customer',
    createdAt: user.createdAt,
  };
}

function authError() {
  return new GraphQLError(
    'Authentication required or session expired',
    {
      extensions: {
        code: 'UNAUTHENTICATED',
      },
    }
  );
}

async function requireUser(params) {
  try {
    return await authenticateRequest(params);
  } catch (error) {
    if (error.statusCode === 401) {
      throw authError();
    }

    throw error;
  }
}

function createResolvers(params) {
  return {
    signup: async ({ input }) => {
      const errors = validateSignup(input);

      if (errors.length > 0) {
        throw new GraphQLError(errors.join(', '), {
          extensions: {
            code: 'BAD_USER_INPUT',
          },
        });
      }

      try {
        const user = await registerUser(params, input);

        return {
          success: true,
          message: 'Registration successful',
          user: safeUser(user),
        };
      } catch (error) {
        if (error.statusCode === 409) {
          throw new GraphQLError(
            'Email is already registered',
            {
              extensions: {
                code: 'CONFLICT',
              },
            }
          );
        }

        throw error;
      }
    },

    login: async ({ input }) => {
      const errors = validateLogin(input);

      if (errors.length > 0) {
        throw new GraphQLError(errors.join(', '), {
          extensions: {
            code: 'BAD_USER_INPUT',
          },
        });
      }

      const user = await authenticateUser(params, input);

      if (!user) {
        throw new GraphQLError(
          'Invalid email or password',
          {
            extensions: {
              code: 'UNAUTHENTICATED',
            },
          }
        );
      }

      const token = generateToken(params, user);

      return {
        success: true,
        message: 'Login successful',
        token,
        tokenType: 'Bearer',
        expiresIn: 900,
        user: safeUser(user),
      };
    },

    me: async () => {
      const user = await requireUser(params);

      return safeUser(user);
    },

    products: async ({
      search = '',
      category = '',
      sort = 'name_asc',
      page = 1,
      limit = 6,
    }) => {
      await requireUser(params);

      const result = await listProducts(params, {
        search,
        category,
        sort,
        page,
        limit,
      });

      return {
        items: result.products,
        pagination: result.pagination,
      };
    },

    product: async ({ id }) => {
      await requireUser(params);

      return getDetails(params, id);
    },
  };
}

module.exports = {
  createResolvers,
};