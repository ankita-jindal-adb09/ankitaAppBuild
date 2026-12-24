jest.mock('../actions/repositories/userRepository', () => ({
  findUserById: jest.fn(),
}));

const jwt = require('jsonwebtoken');
const { findUserById } = require('../actions/repositories/userRepository');
const { authenticateRequest } = require('../actions/utils/auth');

const params = {
  JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters',
  __ow_headers: {},
};

beforeEach(() => {
  jest.clearAllMocks();
  params.__ow_headers.authorization = '';
});

test('authenticates a valid signed token and loads its user', async () => {
  const user = { id: 'user-1', email: 'customer@example.com', role: 'customer' };
  findUserById.mockResolvedValue(user);
  params.__ow_headers.authorization = `Bearer ${jwt.sign(
    { sub: user.id },
    params.JWT_SECRET,
    { algorithm: 'HS256', issuer: 'adobe-auth-app', audience: 'adobe-auth-users' }
  )}`;

  await expect(authenticateRequest(params)).resolves.toBe(user);
  expect(findUserById).toHaveBeenCalledWith(params, user.id);
});

test('rejects missing and invalid tokens', async () => {
  params.__ow_headers.authorization = '';
  await expect(authenticateRequest(params)).rejects.toMatchObject({ statusCode: 401 });

  params.__ow_headers.authorization = 'Bearer invalid';
  await expect(authenticateRequest(params)).rejects.toMatchObject({ statusCode: 401 });
  expect(findUserById).not.toHaveBeenCalled();
});

test('grants admin role to allowlisted users and rejects inactive users', async () => {
  const token = jwt.sign(
    { sub: 'admin-user' },
    params.JWT_SECRET,
    { algorithm: 'HS256', issuer: 'adobe-auth-app', audience: 'adobe-auth-users' }
  );
  params.__ow_headers.authorization = `Bearer ${token}`;
  params.ADMIN_EMAILS = 'admin@example.com';
  const user = { id: 'admin-user', email: 'admin@example.com', role: 'customer' };
  findUserById.mockResolvedValueOnce(user);

  await expect(authenticateRequest(params)).resolves.toMatchObject({ role: 'admin' });

  findUserById.mockResolvedValueOnce({ ...user, isActive: false });
  await expect(authenticateRequest(params)).rejects.toMatchObject({ statusCode: 401 });
  delete params.ADMIN_EMAILS;
});
