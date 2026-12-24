export function setupPasswordToggles() {
    document.querySelectorAll('[data-password-toggle]').forEach((button) => {
        const input = document.getElementById(button.getAttribute('aria-controls'))
        const label = document.querySelector(`label[for="${input.id}"]`)
        const fieldName = label.textContent.trim().toLowerCase()

        button.addEventListener('click', () => {
            const isVisible = input.type === 'password'
            input.type = isVisible ? 'text' : 'password'
            button.textContent = isVisible ? 'Hide' : 'Show'
            button.setAttribute('aria-label', `${isVisible ? 'Hide' : 'Show'} ${fieldName}`)
        })
    })
}
