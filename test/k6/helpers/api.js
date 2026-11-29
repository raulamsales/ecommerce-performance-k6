// Módulo único com todas as chamadas HTTP usadas nos cenários.
// Mantém os scripts de cenário mais limpos e evita repetir headers/URLs.
import http from 'k6/http';
import { BASE_URL } from './env.js';

export function status() {
  return http.get(`${BASE_URL}/status`, { tags: { name: 'status' } });
}

export function register(user) {
  return http.post(`${BASE_URL}/auth/register`, JSON.stringify(user), {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'auth_register' },
  });
}

export function login(email, password) {
  return http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email, password }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'auth_login' },
    }
  );
}

export function listProducts(token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return http.get(`${BASE_URL}/products`, { headers, tags: { name: 'list_products' } });
}

export function searchProducts(query) {
  return http.get(`${BASE_URL}/search/products${query}`, {
    tags: { name: 'search_products' },
  });
}

export function addToCart(token, productId, quantity) {
  return http.post(
    `${BASE_URL}/cart/items`,
    JSON.stringify({ productId, quantity }),
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      tags: { name: 'add_to_cart' },
    }
  );
}

export function checkout(token) {
  return http.post(`${BASE_URL}/orders`, null, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { name: 'checkout' },
  });
}

export function listOrders(token) {
  return http.get(`${BASE_URL}/orders`, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { name: 'list_orders' },
  });
}
