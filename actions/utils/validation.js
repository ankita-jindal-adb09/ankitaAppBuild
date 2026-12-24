function validateSignup(data) {
  const errors = [];
  if (typeof data.username !== 'string' || !/^[A-Za-z0-9_.-]{3,30}$/.test(data.username.trim())) {
    errors.push('Username must be 3-30 characters: letters, numbers, ., _ or -');
  }
  for (const field of ['firstName', 'lastName']) {
    if (typeof data[field] !== 'string' || !data[field].trim() || data[field].trim().length > 100) {
      errors.push(`${field} must contain 1 to 100 characters`);
    }
  }
  if (typeof data.email !== 'string' || data.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.push('A valid email address is required');
  }
  if (typeof data.password !== 'string' || Buffer.byteLength(data.password, 'utf8') < 12 || Buffer.byteLength(data.password, 'utf8') > 72) {
    errors.push('Password must contain 12 to 72 characters');
  }
  return errors;
}

function validateLogin(data) {
  if (typeof data.email !== 'string' || typeof data.password !== 'string' || !data.email.trim() || !data.password) {
    return ['Email and password are required'];
  }
  return [];
}

module.exports = { validateSignup, validateLogin };
