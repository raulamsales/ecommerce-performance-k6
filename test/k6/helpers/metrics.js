// Métricas customizadas, além das métricas padrão que o k6 já coleta
// (http_req_duration, http_req_failed etc).
import { Trend, Counter, Rate } from 'k6/metrics';

// Trend: tempo, em ms, do fechamento do pedido (POST /orders).
export const checkoutDuration = new Trend('checkout_duration', true);

// Trend: tempo, em ms, da adição de um item ao carrinho.
export const cartAddDuration = new Trend('cart_add_duration', true);

// Rate: percentual de logins que retornaram token com sucesso.
export const loginSuccessRate = new Rate('login_success_rate');

// Counter: quantidade de respostas do catálogo (produtos/busca) que
// vieram com erro ou acima do SLO de latência. Usado para evidenciar
// os endpoints com degradação proposital da API.
export const degradedCatalogResponses = new Counter('degraded_catalog_responses');
