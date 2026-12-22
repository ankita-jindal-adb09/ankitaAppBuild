import actions from "../src/config.json";
import { getToken, setToken, redirectWithMessage, showFlashMessage } from '../src/lib/auth.js';

window.onload = () => {
    // Already logged in: go straight to the dashboard
    if (getToken()) {
        window.location.replace('./dashboard.html')
        return
    }

    const authMessage = document.getElementById('authMessage')
    showFlashMessage(authMessage)

    document.getElementById('loginForm').addEventListener('submit', async (event) => {
        event.preventDefault()
        authMessage.textContent = ''

        const email = document.getElementById('loginEmail').value.trim()
        const password = document.getElementById('loginPassword').value

        try {
            const response = await fetch(actions['ankitaAppBuild/login'], {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password })
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Login failed')
            }

            if (!data.token) {
                throw new Error('Login response did not contain a token')
            }

            setToken(data.token)

            document.getElementById('loginForm').reset()

            redirectWithMessage('./dashboard.html', 'Login successful!')
        } catch (error) {
            authMessage.textContent = error.message
        }
    })
}
