// Cenário 1: jornada completa de compra, em modelo FECHADO
// (carga baseada em quantidade de usuários virtuais).
//
// Cada iteração: cadastra um usuário novo (dado único), faz login,
// lista produtos, adiciona um item ao carrinho e fecha o pedido.
// Reaproveita, na mesma iteração, o token obtido no login para
// autenticar as próximas três requisições.
import { sleep, check } from 'k6';
import { randomUser } from '../helpers/generators.js';
import { register, login, listProducts, addToCart, checkout } from '../helpers/api.js';
import { checkoutDuration, cartAddDuration, loginSuccessRate } from '../helpers/metrics.js';
import { THINK_TIME_MIN, THINK_TIME_MAX } from '../helpers/env.js';

// Think Time: pausa aleatória entre as ações, simulando o tempo que um
// usuário real gastaria lendo a página antes do próximo clique.
function thinkTime() {
  sleep(Math.random() * (THINK_TIME_MAX - THINK_TIME_MIN) + THINK_TIME_MIN);
}

export function shoppingJourney(setupData) {
  // Geração dinâmica de dados: um usuário novo e único a cada iteração.
  const user = randomUser();

  const registerRes = register(user);
  check(registerRes, {
    'cadastro: status 201': (r) => r.status === 201,
  });
  thinkTime();

  const loginRes = login(user.email, user.password);
  const loginOk = check(loginRes, {
    'login: status 200': (r) => r.status === 200,
    'login: token presente': (r) => !!r.json('token'),
  });
  loginSuccessRate.add(loginOk);
  if (!loginOk) {
    return;
  }

  // Reaproveitamento de dados de outra request: o token do login é
  // usado em todas as chamadas autenticadas que vêm a seguir.
  const token = loginRes.json('token');
  thinkTime();

  const productsRes = listProducts(token);
  const productsOk = check(productsRes, {
    'produtos: status 200': (r) => r.status === 200,
    'produtos: lista nao vazia': (r) => r.json('items') && r.json('items').length > 0,
  });
  thinkTime();

  // Reaproveita a lista de produtos obtida no setup() quando a chamada
  // acima falha por algum motivo, evitando que o cenário pare aqui.
  let productId;
  if (productsOk) {
    productId = productsRes.json('items')[0].id;
  } else if (setupData && setupData.sampleProductIds && setupData.sampleProductIds.length) {
    productId = setupData.sampleProductIds[0];
  }

  if (!productId) {
    return;
  }

  const cartStart = Date.now();
  const cartRes = addToCart(token, productId, 1);
  cartAddDuration.add(Date.now() - cartStart);
  check(cartRes, {
    'carrinho: status 201': (r) => r.status === 201,
  });
  thinkTime();

  const checkoutStart = Date.now();
  const orderRes = checkout(token);
  checkoutDuration.add(Date.now() - checkoutStart);
  check(orderRes, {
    'pedido: status 201': (r) => r.status === 201,
    'pedido: total maior que zero': (r) => r.status !== 201 || r.json('total') > 0,
  });
  thinkTime();
}
