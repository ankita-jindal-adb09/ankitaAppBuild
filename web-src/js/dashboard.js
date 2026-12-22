import axios from 'axios'
import actions from '../src/config.json'
import { getToken, clearToken, redirectWithMessage, showFlashMessage } from '../src/lib/auth.js'

const PRODUCTS_PER_PAGE = 6

const priceFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

function logout(message) {
    clearToken()
    redirectWithMessage('./login.html', message)
}

async function loadDashboard(token) {
    const response = await fetch(actions['ankitaAppBuild/dashboard'], {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` }
    })

    let data = {}
    try {
        data = await response.json()
    } catch (e) {
        // response body is not JSON
    }

    // Token rejected (invalid, expired, or user no longer active)
    if (response.status === 401) {
        logout('Your session has expired. Please log in again.')
        return null
    }

    if (!response.ok) {
        throw new Error(data.error || `Failed to load dashboard (status ${response.status})`)
    }

    return data.user
}

// ---------- Products ----------

async function fetchProducts(token, query) {
    try {
        const response = await axios.get(actions['ankitaAppBuild/get-products'], {
            headers: { Authorization: `Bearer ${token}` },
            params: query
        })

        return response.data
    } catch (error) {
        const status = error.response && error.response.status

        // Token rejected (invalid, expired, or user no longer active)
        if (status === 401) {
            logout('Your session has expired. Please log in again.')
            return null
        }

        const message = error.response && error.response.data && error.response.data.message
        throw new Error(message || `Failed to load products (status ${status || 'network error'})`)
    }
}

function createElement(tag, className, text) {
    const element = document.createElement(tag)

    if (className) {
        element.className = className
    }

    if (text !== undefined) {
        element.textContent = text
    }

    return element
}

function createProductCard(product) {
    const card = createElement('article', 'product-card')

    const media = createElement('div', 'product-media')

    if (product.imageUrl) {
        const image = createElement('img')
        image.src = product.imageUrl
        image.alt = product.name
        image.loading = 'lazy'
        // Broken image: fall back to the placeholder
        image.addEventListener('error', () => image.remove())
        media.appendChild(image)
    }

    const body = createElement('div', 'product-body')

    body.appendChild(createElement('span', 'product-category', product.category))
    body.appendChild(createElement('h3', 'product-name', product.name))

    if (product.brand) {
        body.appendChild(createElement('p', 'product-brand', product.brand))
    }

    body.appendChild(createElement('p', 'product-description', product.description))

    const footer = createElement('div', 'product-footer')
    footer.appendChild(createElement('span', 'product-price', priceFormat.format(product.price)))

    const inStock = product.stock > 0
    footer.appendChild(createElement(
        'span',
        inStock ? 'product-stock' : 'product-stock out-of-stock',
        inStock ? `${product.stock} in stock` : 'Out of stock'
    ))

    body.appendChild(footer)
    card.append(media, body)

    return card
}

function initProducts(token) {
    const filters = document.getElementById('productFilters')
    const grid = document.getElementById('productGrid')
    const message = document.getElementById('productsMessage')
    const count = document.getElementById('productCount')
    const prevButton = document.getElementById('prevPage')
    const nextButton = document.getElementById('nextPage')
    const pageInfo = document.getElementById('pageInfo')

    let page = 1

    function showError(text) {
        message.textContent = text
        message.hidden = false
    }

    async function loadProducts() {
        message.hidden = true
        grid.setAttribute('aria-busy', 'true')
        prevButton.disabled = true
        nextButton.disabled = true

        try {
            const data = await fetchProducts(token, {
                search: filters.elements.search.value.trim() || undefined,
                category: filters.elements.category.value.trim() || undefined,
                sort: filters.elements.sort.value,
                page,
                limit: PRODUCTS_PER_PAGE
            })

            if (!data) {
                return
            }

            const { products, pagination } = data

            grid.replaceChildren(...products.map(createProductCard))

            if (products.length === 0) {
                grid.appendChild(createElement('p', 'products-empty', 'No products found.'))
            }

            count.textContent = `${pagination.total} product${pagination.total === 1 ? '' : 's'}`
            pageInfo.textContent = `Page ${pagination.page} of ${Math.max(pagination.totalPages, 1)}`
            prevButton.disabled = pagination.page <= 1
            nextButton.disabled = pagination.page >= pagination.totalPages
        } catch (error) {
            grid.replaceChildren()
            showError(error.message)
        } finally {
            grid.removeAttribute('aria-busy')
        }
    }

    filters.addEventListener('submit', (event) => {
        event.preventDefault()
        page = 1
        loadProducts()
    })

    prevButton.addEventListener('click', () => {
        page -= 1
        loadProducts()
    })

    nextButton.addEventListener('click', () => {
        page += 1
        loadProducts()
    })

    loadProducts()
}

// Not logged in: send the visitor to the login page
const token = getToken()

if (!token) {
    window.location.replace('./login.html')
} else {
    window.onload = async () => {
        const authMessage = document.getElementById('authMessage')
        showFlashMessage(authMessage)

        document.getElementById('logoutBtn').addEventListener('click', () => logout())

        initProducts(token)

        try {
            const user = await loadDashboard(token)

            if (user) {
                document.getElementById('welcomeTitle').textContent = `Welcome, ${user.firstName}!`
                document.getElementById('welcomeText').textContent =
                    `Logged in as ${user.email} (${user.role}).`
            }
        } catch (error) {
            authMessage.textContent = error.message
        }
    }
}
