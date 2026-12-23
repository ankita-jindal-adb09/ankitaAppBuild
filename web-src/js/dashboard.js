import axios from 'axios'
import actions from '../src/config.json'
import {
    getToken,
    clearToken,
    redirectWithMessage,
    showFlashMessage
} from '../src/lib/auth.js'

const PRODUCTS_PER_PAGE = 6

const PRODUCTS_ACTION = actions['ankitaAppBuild/product']

const priceFormat = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR'
})

// ---------- Authentication ----------

function logout(message) {
    clearToken()
    redirectWithMessage('./login.html', message)
}

async function loadDashboard(token) {
    const response = await fetch(actions['ankitaAppBuild/dashboard'], {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${token}`
        }
    })

    let data = {}

    try {
        data = await response.json()
    } catch (error) {
        // Response is not JSON
    }

    if (response.status === 401) {
        logout('Your session has expired. Please log in again.')
        return null
    }

    if (!response.ok) {
        throw new Error(
            data.error ||
            `Failed to load dashboard (${response.status})`
        )
    }

    return data.user
}

// ---------- Products API ----------

async function fetchProducts(token, query) {
    try {
        const response = await axios.get(
            actions['ankitaAppBuild/get-products'],
            {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                params: query
            }
        )

        return response.data

    } catch (error) {
        handleApiError(error, 'Failed to load products')
    }
}

// ---------- Admin Product API ----------

async function productOperation(token, payload) {
    if (!PRODUCTS_ACTION) {
        throw new Error(
            'Products action URL is missing from config.json'
        )
    }

    try {
        const response = await axios.post(
            PRODUCTS_ACTION,
            payload,
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            }
        )

        return response.data

    } catch (error) {
        handleApiError(error, 'Product operation failed')
    }
}

function handleApiError(error, fallback) {
    const status = error.response?.status

    if (status === 401) {
        logout('Your session has expired. Please log in again.')
        throw new Error('Session expired')
    }

    if (status === 403) {
        throw new Error(
            'Access denied. Administrator permission is required.'
        )
    }

    const data = error.response?.data

    // Validation errors come back as a list; show them with the message
    const details = Array.isArray(data?.errors)
        ? `: ${data.errors.join(', ')}`
        : ''

    throw new Error(
        (
            data?.message ||
            data?.error ||
            error.message ||
            fallback
        ) + details
    )
}

// ---------- DOM Helper ----------

function createElement(tag, className, text) {
    const element = document.createElement(tag)

    if (className) {
        element.className = className
    }

    if (text !== undefined && text !== null) {
        element.textContent = text
    }

    return element
}

// ---------- Product Card ----------

function createProductCard(product, isAdmin, handlers) {
    const card = createElement('article', 'product-card')

    const productLink = createElement('a', 'product-card-link')

    productLink.href =
        `./product.html?productId=${encodeURIComponent(product.productId)}`

    // Product image
    const media = createElement('div', 'product-media')

    if (product.imageUrl) {
        const image = createElement('img')

        image.src = product.imageUrl
        image.alt = product.name || 'Perfume product'
        image.loading = 'lazy'

        image.addEventListener('error', () => image.remove())

        media.appendChild(image)
    }

    // Product information
    const body = createElement('div', 'product-body')

    body.appendChild(
        createElement(
            'span',
            'product-category',
            product.category || 'Perfume'
        )
    )

    body.appendChild(
        createElement(
            'h3',
            'product-name',
            product.name || 'Unnamed Product'
        )
    )

    if (product.brand) {
        body.appendChild(
            createElement('p', 'product-brand', product.brand)
        )
    }

    body.appendChild(
        createElement(
            'p',
            'product-description',
            product.description || ''
        )
    )

    // Product footer
    const footer = createElement('div', 'product-footer')

    const price = product.price == null
        ? NaN
        : Number(product.price)

    footer.appendChild(
        createElement(
            'span',
            'product-price',
            Number.isFinite(price)
                ? priceFormat.format(price)
                : 'Price unavailable'
        )
    )

    const stockQuantity = Number(product.stock) || 0
    const inStock = stockQuantity > 0

    footer.appendChild(
        createElement(
            'span',
            inStock
                ? 'product-stock'
                : 'product-stock out-of-stock',
            inStock
                ? `${stockQuantity} in stock`
                : 'Out of stock'
        )
    )

    body.appendChild(footer)

    productLink.append(media, body)

    card.appendChild(productLink)

    // ---------- Admin Buttons ----------

    if (isAdmin) {
        const actionsContainer = createElement(
            'div',
            'product-admin-actions'
        )

        const editButton = createElement(
            'button',
            'btn btn-edit',
            'Edit'
        )

        editButton.type = 'button'

        editButton.addEventListener('click', () => {
            handlers.onEdit(product)
        })

        const deleteButton = createElement(
            'button',
            'btn btn-delete',
            'Delete'
        )

        deleteButton.type = 'button'

        deleteButton.addEventListener('click', () => {
            handlers.onDelete(product)
        })

        actionsContainer.append(editButton, deleteButton)

        card.appendChild(actionsContainer)
    }

    return card
}

// Fields shared by the add and edit forms
const PRODUCT_FIELDS = [
    { name: 'productId', label: 'Product ID', type: 'text', required: true, maxLength: 40 },
    { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 150 },
    { name: 'brand', label: 'Brand', type: 'text', maxLength: 100 },
    { name: 'category', label: 'Category', type: 'text', required: true, maxLength: 100 },
    { name: 'price', label: 'Price (INR)', type: 'number', required: true, min: 0, step: '0.01' },
    { name: 'stock', label: 'Stock', type: 'number', required: true, min: 0, step: '1' },
    { name: 'imageUrl', label: 'Image URL', type: 'text', wide: true, maxLength: 2048 },
    { name: 'description', label: 'Description', type: 'textarea', required: true, wide: true, maxLength: 5000 }
]

// ---------- Product Listing ----------

function initProducts(token, isAdmin) {
    const filters = document.getElementById('productFilters')
    const grid = document.getElementById('productGrid')
    const message = document.getElementById('productsMessage')
    const count = document.getElementById('productCount')

    const prevButton = document.getElementById('prevPage')
    const nextButton = document.getElementById('nextPage')
    const pageInfo = document.getElementById('pageInfo')

    let page = 1

    function showMessage(text, isError = false) {
        message.textContent = text
        message.hidden = false
        message.style.color = isError ? '#dc2626' : '#15803d'
        message.style.background = isError ? '#fef2f2' : '#ecfdf5'
    }

    // ---------- Delete Product ----------

    async function deleteProduct(product) {
        if (!isAdmin) return

        const confirmed = window.confirm(
            `Are you sure you want to delete "${product.name}"?`
        )

        if (!confirmed) return

        try {
            await productOperation(token, {
                operation: 'delete',
                productId: product.productId
            })

            await loadProducts()

            showMessage('Product deleted successfully.')

        } catch (error) {
            showMessage(error.message, true)
        }
    }

    // ---------- Edit Product ----------

    function editProduct(product) {
        if (!isAdmin) return

        showEditForm(product)
    }

    function showEditForm(product) {
        const overlay = createElement(
            'div',
            'product-edit-overlay'
        )

        const form = createElement(
            'form',
            'product-form'
        )

        // Add mode when no product is passed in
        const isNew = !product
        const values = product || {}
        const inputs = {}

        form.appendChild(
            createElement(
                'h2',
                'product-form-title',
                isNew ? 'Add product' : `Edit ${product.name}`
            )
        )

        const fieldGrid = createElement('div', 'product-form-grid')

        for (const field of PRODUCT_FIELDS) {
            const label = createElement(
                'label',
                field.wide ? 'form-field form-field-wide' : 'form-field'
            )

            label.appendChild(createElement('span', null, field.label))

            const input = field.type === 'textarea'
                ? createElement('textarea')
                : createElement('input')

            if (field.type !== 'textarea') {
                input.type = field.type
            }

            input.name = field.name
            input.value = values[field.name] ?? ''
            input.required = field.required === true

            // The product ID is the key, so it can't change on edit
            input.disabled = field.name === 'productId' && !isNew

            if (field.maxLength) {
                input.maxLength = field.maxLength
            }

            if (field.min !== undefined) {
                input.min = field.min
            }

            if (field.step) {
                input.step = field.step
            }

            label.appendChild(input)
            fieldGrid.appendChild(label)
            inputs[field.name] = input
        }

        const formMessage = createElement('p', 'message product-form-error')
        formMessage.hidden = true

        const cancelButton = createElement('button', 'btn btn-outline', 'Cancel')
        cancelButton.type = 'button'
        cancelButton.addEventListener('click', () => overlay.remove())

        const submitButton = createElement(
            'button',
            'btn',
            isNew ? 'Create product' : 'Save changes'
        )
        submitButton.type = 'submit'

        const footer = createElement('div', 'product-form-actions')
        footer.append(cancelButton, submitButton)

        form.append(fieldGrid, formMessage, footer)

        form.addEventListener('submit', async (event) => {
            event.preventDefault()

            const payload = {
                operation: isNew ? 'create' : 'update'
            }

            for (const field of PRODUCT_FIELDS) {
                const value = inputs[field.name].value.trim()

                // Blank image URL is left out (the schema rejects '')
                if (field.name === 'imageUrl' && !value) {
                    continue
                }

                payload[field.name] = field.type === 'number'
                    ? Number(value)
                    : value
            }

            payload.productId = payload.productId.toUpperCase()

            submitButton.disabled = true
            formMessage.hidden = true

            try {
                await productOperation(token, payload)

                overlay.remove()
                await loadProducts()

                showMessage(
                    isNew
                        ? 'Product created successfully.'
                        : 'Product updated successfully.'
                )
            } catch (error) {
                formMessage.textContent = error.message
                formMessage.hidden = false
                submitButton.disabled = false
            }
        })

        // Click outside the form to close it
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) {
                overlay.remove()
            }
        })

        overlay.appendChild(form)
        document.body.appendChild(overlay)

        inputs[isNew ? 'productId' : 'name'].focus()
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

            // Last product on this page was deleted: step back one page
            if (products.length === 0 && page > 1) {
                page -= 1
                await loadProducts()
                return
            }

            grid.replaceChildren(
                ...products.map((product) => createProductCard(product, isAdmin, {
                    onEdit: editProduct,
                    onDelete: deleteProduct
                }))
            )

            if (products.length === 0) {
                grid.appendChild(createElement('p', 'products-empty', 'No products found.'))
            }

            count.textContent = `${pagination.total} product${pagination.total === 1 ? '' : 's'}`
            pageInfo.textContent = `Page ${pagination.page} of ${Math.max(pagination.totalPages, 1)}`
            prevButton.disabled = pagination.page <= 1
            nextButton.disabled = pagination.page >= pagination.totalPages
        } catch (error) {
            grid.replaceChildren()
            showMessage(error.message, true)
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

    // Only admins see the Add button
    if (isAdmin) {
        const addButton = createElement('button', 'btn btn-add', '+ Add product')
        addButton.type = 'button'
        addButton.addEventListener('click', () => showEditForm(null))

        document.querySelector('.products-header').appendChild(addButton)
    }

    loadProducts()
}

// ---------- Page Start ----------

// Not logged in: send the visitor to the login page
const token = getToken()

if (!token) {
    window.location.replace('./login.html')
} else {
    window.onload = async () => {
        const authMessage = document.getElementById('authMessage')
        showFlashMessage(authMessage)

        document.getElementById('logoutBtn').addEventListener('click', () => logout())

        try {
            const user = await loadDashboard(token)

            // Session expired: the visitor is already on their way to login
            if (!user) {
                return
            }

            document.getElementById('welcomeTitle').textContent = `Welcome, ${user.firstName}!`
            document.getElementById('welcomeText').textContent =
                `Logged in as ${user.email} (${user.role}).`

            // Role decides what the page offers; the server checks it again
            initProducts(token, user.role === 'admin')
        } catch (error) {
            authMessage.textContent = error.message

            // Role unknown: show the products read-only
            initProducts(token, false)
        }
    }
}
