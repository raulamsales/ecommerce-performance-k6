// Arquivo de entrada do teste. Só organiza: importa a lógica de cada
// cenário dos seus próprios módulos (modularização) e define options,
// thresholds e o setup() que roda uma única vez antes de tudo.
import { status, register, listProducts } from './helpers/api.js';
import { shoppingJourney } from './scenarios/closedShopping.js';
import { loginAndBrowseOrders, usuariosLogin } from './scenarios/closedLoginBrowse.js';
import { catalogBrowsing } from './scenarios/openCatalog.js';
import {
  CLOSED_MODEL_VUS,
  LOGIN_SCENARIO_VUS,
  OPEN_MODEL_RATE,
  SLO_MS,
} from './helpers/env.js';

export const options = {
  scenarios: {
    // Modelo FECHADO: carga baseada em usuários virtuais (ramping-vus),
    // com rampup (sobe) e rampdown (desce) definidos em "stages".
    compra_modelo_fechado: {
      executor: 'ramping-vus',
      exec: 'shopping',
      startVUs: 0,
      stages: [
        { duration: '10s', target: CLOSED_MODEL_VUS }, // Rampup
        { duration: '20s', target: CLOSED_MODEL_VUS }, // carga sustentada
        { duration: '10s', target: 0 }, // Rampdown
      ],
    },

    // Também modelo FECHADO, mas usando a massa de dados do Shared Array
    // em vez de dados gerados dinamicamente.
    login_massa_dados_fechado: {
      executor: 'ramping-vus',
      exec: 'loginBrowse',
      startVUs: 0,
      stages: [
        { duration: '10s', target: LOGIN_SCENARIO_VUS }, // Rampup
        { duration: '20s', target: LOGIN_SCENARIO_VUS },
        { duration: '10s', target: 0 }, // Rampdown
      ],
    },

    // Modelo ABERTO: carga baseada em throughput (ramping-arrival-rate),
    // usado de propósito contra os endpoints de catálogo para evidenciar
    // a degradação de latência/erro que eles têm sob carga crescente.
    catalogo_modelo_aberto: {
      executor: 'ramping-arrival-rate',
      exec: 'catalog',
      startRate: 5,
      timeUnit: '1s',
      preAllocatedVUs: 30,
      maxVUs: 150,
      stages: [
        { duration: '15s', target: OPEN_MODEL_RATE }, // cruza o 1o degrau de degradacao (>30 rps)
        { duration: '20s', target: OPEN_MODEL_RATE * 5 }, // cruza o 2o degrau (>60 rps)
        { duration: '10s', target: 0 },
      ],
    },
  },

  thresholds: {
    // SLO definido no enunciado, valendo para TODOS os endpoints:
    // - latência/duração média (avg) de até 400ms
    // - até 1% de erros da aplicação
    http_req_duration: [`avg<${SLO_MS}`],
    http_req_failed: ['rate<0.01'],

    // Thresholds por endpoint (tag "name", definida em helpers/api.js).
    // Quando o SLO é violado, o resumo do k6 marca com ✗ exatamente o
    // endpoint problemático. É assim que evidenciamos os endpoints com
    // degradação (ver seção "Bônus" do README e docs/EVIDENCIAS.md).
    'http_req_duration{name:auth_login}': [`avg<${SLO_MS}`],
    'http_req_failed{name:auth_login}': ['rate<0.01'],
    'http_req_duration{name:list_products}': [`avg<${SLO_MS}`],
    'http_req_failed{name:list_products}': ['rate<0.01'],
    'http_req_duration{name:search_products}': [`avg<${SLO_MS}`],
    'http_req_failed{name:search_products}': ['rate<0.01'],
    'http_req_duration{name:add_to_cart}': [`avg<${SLO_MS}`],
    'http_req_failed{name:add_to_cart}': ['rate<0.01'],
    'http_req_duration{name:checkout}': [`avg<${SLO_MS}`],
    'http_req_failed{name:checkout}': ['rate<0.01'],
    'http_req_duration{name:list_orders}': [`avg<${SLO_MS}`],
    'http_req_failed{name:list_orders}': ['rate<0.01'],

    // Métricas customizadas.
    checkout_duration: [`avg<${SLO_MS}`],
    login_success_rate: ['rate>0.99'],
  },
};

// setup(): roda uma única vez, antes de qualquer VU começar a iterar.
// 1) Confere que a API está de pé.
// 2) Cadastra os usuários da massa de dados (Shared Array), já que o
//    armazenamento da API é em memória e reinicia a cada "npm start".
// 3) Busca uma amostra de produtos para servir de dado de apoio aos VUs.
export function setup() {
  const health = status();
  if (health.status !== 200) {
    throw new Error('API indisponível antes de iniciar o teste (GET /status falhou).');
  }

  usuariosLogin.forEach((user) => {
    // Se o usuário já existir (por exemplo, numa segunda execução sem
    // reiniciar a API), o cadastro falha com conflito e seguimos
    // normalmente: o login do cenário 2 vai funcionar do mesmo jeito.
    register(user);
  });

  const productsRes = listProducts();
  let sampleProductIds = [];
  if (productsRes.status === 200) {
    sampleProductIds = productsRes.json('items').slice(0, 5).map((p) => p.id);
  }

  return { sampleProductIds };
}

export function shopping(data) {
  shoppingJourney(data);
}

export function loginBrowse() {
  loginAndBrowseOrders();
}

export function catalog() {
  catalogBrowsing();
}
