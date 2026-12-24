import actions from "../src/config.json";
import { getToken, setToken, redirectWithMessage, showFlashMessage } from '../src/lib/auth.js';
import { graphqlRequest } from '../src/lib/graphql.js';
import { setupPasswordToggles } from './password-toggle.js';

window.onload = () => {
    setupPasswordToggles()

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
            const data = await graphqlRequest(
                actions['ankitaAppBuild/graphql'],
                `mutation Login($input: LoginInput!) {
                    login(input: $input) { token }
                }`,
                { input: { email, password } }
            )

            if (!data.login?.token) {
                throw new Error('Login response did not contain a token')
            }

            setToken(data.login.token)

            document.getElementById('loginForm').reset()

            redirectWithMessage('./dashboard.html', 'Login successful!')
        } catch (error) {
            authMessage.textContent = error.message
        }
    })
}
