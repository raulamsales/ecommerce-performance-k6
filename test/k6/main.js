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
    // SLO geral do projeto: até 400ms de latência.
    http_req_duration: [`p(95)<${SLO_MS}`],
    http_req_failed: ['rate<0.05'],

    // Thresholds por cenário/endpoint. O k6 tagueia cada métrica com o
    // nome do cenário automaticamente (tag "scenario"), e nossos helpers
    // tagueiam cada chamada com o nome do endpoint (tag "name").
    'http_req_duration{scenario:compra_modelo_fechado}': [`p(95)<${SLO_MS}`],

    // Estes dois abaixo são esperados FALHAR quando o throughput sobe,
    // porque "products" e "search" têm degradação proposital na API.
    // É assim que evidenciamos, nos resultados, quais endpoints são os
    // problemáticos (ver seção "Bônus" do README).
    'http_req_duration{name:list_products}': [`p(95)<${SLO_MS}`],
    'http_req_duration{name:search_products}': [`p(95)<${SLO_MS}`],

    // Métricas customizadas.
    checkout_duration: ['p(95)<2000'],
    login_success_rate: ['rate>0.95'],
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
