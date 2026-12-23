import actions from '../src/config.json'
import { getToken, clearToken, redirectWithMessage } from '../src/lib/auth.js'

const priceFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function logout(message) {
    clearToken()
    redirectWithMessage('./login.html', message)
}

async function fetchProduct(token, id) {
    const url = new URL(actions['ankitaAppBuild/get-product-details'])
    url.searchParams.set('id', id)

    const response = await fetch(url, {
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
        throw new Error(data.message || `Failed to load product (status ${response.status})`)
    }

    return data.product
}

function setText(id, text) {
    document.getElementById(id).textContent = text
}

function formatDate(value) {
    return value ? dateFormat.format(new Date(value)) : '—'
}

function renderProduct(product) {
    const media = document.getElementById('productMedia')

    if (product.imageUrl) {
        const image = document.createElement('img')
        image.src = product.imageUrl
        image.alt = product.name
        // Broken image: fall back to the placeholder
        image.addEventListener('error', () => image.remove())
        media.replaceChildren(image)
    }

    document.title = `${product.name} | Maison des Parfums`

    setText('productCategory', product.category)
    setText('productName', product.name)
    setText('productBrand', product.brand || '')
    document.getElementById('productBrand').hidden = !product.brand

    setText('productPrice', priceFormat.format(product.price))

    const stock = document.getElementById('productStock')
    const inStock = product.stock > 0
    stock.textContent = inStock ? `${product.stock} in stock` : 'Out of stock'
    stock.classList.toggle('out-of-stock', !inStock)

    setText('productDescription', product.description)
    setText('specId', product.productId)
    setText('specCategory', product.category)
    setText('specAdded', formatDate(product.createdAt))
    setText('specUpdated', formatDate(product.updatedAt))

    document.getElementById('productDetails').hidden = false
}

function showError(text) {
    const message = document.getElementById('productMessage')
    message.textContent = text
    message.hidden = false
}

async function loadProduct(token) {
    const productId = new URLSearchParams(window.location.search).get('productId')

    try {
        if (!productId) {
            throw new Error('Product ID is missing')
        }

        const product = await fetchProduct(token, productId)

        if (product) {
            renderProduct(product)
        } else {
            throw new Error('Product not found')
        }

    } catch (error) {
        showError(error.message)
    } finally {
        document.getElementById('productLoading').hidden = true
    }
}

// Not logged in: send the visitor to the login page
const token = getToken()

if (!token) {
    window.location.replace('./login.html')
} else {
    document.getElementById('logoutBtn').addEventListener('click', () => logout())
    loadProduct(token)
}
