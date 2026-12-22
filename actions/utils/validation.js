function validateSignup(data) {
  const errors = [];

  const name = data.name;
  const email = data.email;
  const password = data.password;

  if (
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    name.trim().length > 100
  ) {
    errors.push('Name must contain 2 to 100 characters');
  }

  if (
    typeof email !== 'string' ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    errors.push('A valid email address is required');
  }

  if (
    typeof password !== 'string' ||
    password.length < 12 ||
    password.length > 72
  ) {
    errors.push('Password must contain 12 to 72 characters');
  }

  return errors;
}

function validateLogin(data) {
  if (
    typeof data.email !== 'string' ||
    typeof data.password !== 'string' ||
    !data.email.trim() ||
    !data.password
  ) {
    return ['Email and password are required'];
  }

  return [];
}

module.exports = {
  validateSignup,
  validateLogin,
};