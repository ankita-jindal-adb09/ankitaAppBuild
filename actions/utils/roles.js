function isAdminEmail(params, email) {
  const configured = params.ADMIN_EMAILS || '';
  const emails = Array.isArray(configured) ? configured : String(configured).split(',');
  const normalizedEmail = String(email || '').trim().toLowerCase();
  return emails.some((value) => String(value).trim().toLowerCase() === normalizedEmail);
}

module.exports = { isAdminEmail };
