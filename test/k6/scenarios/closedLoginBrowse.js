// Cenário 2: login e consulta de pedidos, também em modelo FECHADO,
// mas usando uma massa de dados fixa (Data Driven Test) em vez de
// dados gerados na hora. Os usuários deste arquivo são cadastrados
// uma única vez, dentro do setup() do main.js.
import { SharedArray } from 'k6/data';
import { sleep, check } from 'k6';
import { login, listOrders } from '../helpers/api.js';
import { loginSuccessRate } from '../helpers/metrics.js';
import { THINK_TIME_MIN, THINK_TIME_MAX } from '../helpers/env.js';

// Leitura de massa de dados de teste de arquivo externo através de
// Shared Array: o arquivo é lido uma única vez e os VUs compartilham
// a mesma cópia em memória, em vez de cada VU carregar o seu.
export const usuariosLogin = new SharedArray('usuarios_login', function () {
  return JSON.parse(open('../data/usuarios_login.json'));
});

function thinkTime() {
  sleep(Math.random() * (THINK_TIME_MAX - THINK_TIME_MIN) + THINK_TIME_MIN);
}

export function loginAndBrowseOrders() {
  // Cada VU usa sempre o mesmo usuário da massa de dados, com base no
  // seu índice (__VU), garantindo distribuição entre os 5 usuários.
  const user = usuariosLogin[__VU % usuariosLogin.length];

  const loginRes = login(user.email, user.password);
  const loginOk = check(loginRes, {
    'login (massa de dados): status 200': (r) => r.status === 200,
    'login (massa de dados): token presente': (r) => !!r.json('token'),
  });
  loginSuccessRate.add(loginOk);
  if (!loginOk) {
    return;
  }

  const token = loginRes.json('token');
  thinkTime();

  const ordersRes = listOrders(token);
  check(ordersRes, {
    'pedidos do usuario: status 200': (r) => r.status === 200,
  });
  thinkTime();
}
