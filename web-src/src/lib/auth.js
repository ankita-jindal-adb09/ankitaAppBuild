// Shared helpers for the login, signup and dashboard pages.

const TOKEN_KEY = 'authToken'
const FLASH_KEY = 'authFlash'

function safeStorage(fn, fallback = null) {
    try {
        return fn(window.sessionStorage)
    } catch (e) {
        return fallback
    }
}

export function getToken() {
    return safeStorage(s => s.getItem(TOKEN_KEY))
}

export function setToken(token) {
    safeStorage(s => s.setItem(TOKEN_KEY, token))
}

export function clearToken() {
    safeStorage(s => s.removeItem(TOKEN_KEY))
}

// Navigate to another page, carrying a one-time message to show there.
export function redirectWithMessage(page, message) {
    if (message) {
        safeStorage(s => s.setItem(FLASH_KEY, message))
    }
    window.location.href = page
}

// Show (and clear) any message passed from the previous page.
export function showFlashMessage(el) {
    const message = safeStorage(s => {
        const value = s.getItem(FLASH_KEY)
        s.removeItem(FLASH_KEY)
        return value
    })
    if (message) {
        el.textContent = message
    }
}
