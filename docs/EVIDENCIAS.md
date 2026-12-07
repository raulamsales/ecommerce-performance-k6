# Evidências: endpoints acima do SLO

## Contexto

- **API testada:** https://github.com/tiagotaq/ecommerce_performance_lab_api (rodando localmente em `http://localhost:3000`)
- **SLO do enunciado (vale para todos os endpoints):**
  - latência/duração **média** das requests de até **400ms**
  - no máximo **1%** de erros da aplicação
- **Data da execução:** 07/12/2026
- **Comando executado** (PowerShell, na raiz do projeto):

```powershell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="docs/relatorio.html"; k6 run test/k6/main.js | Tee-Object -FilePath docs\resultado.txt
```

- **Carga aplicada** (os três cenários rodam ao mesmo tempo):
  - `compra_modelo_fechado`: até 10 VUs (modelo fechado), jornada cadastro → login → produtos → carrinho → pedido
  - `login_massa_dados_fechado`: até 5 VUs (modelo fechado), login com massa de dados → consulta de pedidos
  - `catalogo_modelo_aberto`: modelo aberto subindo de 5 até 75 iterações/s (cada iteração faz `GET /products` e `GET /search/products`)
- **Arquivos de apoio:**
  - Saída completa do terminal: [`resultado.txt`](resultado.txt)
  - Relatório do web dashboard: [`relatorio.html`](relatorio.html)

## Resumo dos endpoints encontrados

Foram encontrados **4 endpoints** fora do SLO, dois por latência e dois por taxa de erros:

| # | Endpoint | Métrica violada | Medido | SLO | Requests |
|---|---|---|---|---|---|
| 1 | `GET /products` | Latência média | **825,71 ms** (p95 = 2,5 s) | ≤ 400 ms | 1166 |
| 2 | `GET /search/products` | Latência média | **1,26 s** (mediana = 2 s) | ≤ 400 ms | 1131 |
| 3 | `POST /orders` | Taxa de erros | **85,29%** (29 de 34) | ≤ 1% | 34 |
| 4 | `GET /orders` | Taxa de erros | **37,50%** (15 de 40) | ≤ 1% | 40 |

Para comparação, os demais endpoints ficaram dentro do SLO na mesma execução: `POST /auth/login` com média de 14,7 ms e 0% de erros, e `POST /cart/items` com média de 0,77 ms e 0% de erros. Isso mostra que o problema está nesses endpoints específicos, e não no ambiente de teste.

### Como o problema foi provado

Cada endpoint recebe uma tag `name` nas requests (ver `test/k6/helpers/api.js`), e o `test/k6/main.js` tem um threshold do SLO para cada tag. Assim, o próprio k6 separa as métricas por endpoint e marca com **✗** os que violaram o SLO:

```
http_req_duration
✗ 'avg<400' avg=950.55ms
  {name:add_to_cart}
  ✓ 'avg<400' avg=767.13µs
  {name:auth_login}
  ✓ 'avg<400' avg=14.7ms
  {name:checkout}
  ✓ 'avg<400' avg=57.83ms
  {name:list_orders}
  ✓ 'avg<400' avg=57.93ms
  {name:list_products}
  ✗ 'avg<400' avg=825.71ms
  {name:search_products}
  ✗ 'avg<400' avg=1.26s
http_req_failed
✗ 'rate<0.01' rate=1.94%
  {name:add_to_cart}
  ✓ 'rate<0.01' rate=0.00%
  {name:auth_login}
  ✓ 'rate<0.01' rate=0.00%
  {name:checkout}
  ✗ 'rate<0.01' rate=85.29%
  {name:list_orders}
  ✗ 'rate<0.01' rate=37.50%
  {name:list_products}
  ✓ 'rate<0.01' rate=0.00%
  {name:search_products}
  ✓ 'rate<0.01' rate=0.00%
```

Thresholds configurados (`test/k6/main.js`):

```js
http_req_duration: [`avg<${SLO_MS}`],
http_req_failed: ['rate<0.01'],
'http_req_duration{name:list_products}': [`avg<${SLO_MS}`],
'http_req_failed{name:list_products}': ['rate<0.01'],
'http_req_duration{name:search_products}': [`avg<${SLO_MS}`],
'http_req_failed{name:search_products}': ['rate<0.01'],
'http_req_duration{name:checkout}': [`avg<${SLO_MS}`],
'http_req_failed{name:checkout}': ['rate<0.01'],
'http_req_duration{name:list_orders}': [`avg<${SLO_MS}`],
'http_req_failed{name:list_orders}': ['rate<0.01'],
// (login e carrinho também têm thresholds, e passaram)
```

---

## Endpoint 1: `GET /products` (latência acima do SLO)

**Request realizada** (`test/k6/helpers/api.js`):

```js
export function listProducts(token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return http.get(`${BASE_URL}/products`, { headers, tags: { name: 'list_products' } });
}
```

Chamada no cenário de modelo aberto (`scenarios/openCatalog.js`) e na jornada de compra (`scenarios/closedShopping.js`).

**Métricas medidas:**

```
{ name:list_products }: avg=825.71ms min=50.07ms med=802.37ms max=2.52s p(90)=2.5s p(95)=2.5s
```

O check do cenário de catálogo também confirma: **61% das respostas** vieram acima de 400 ms (`✗ 679` de 1131).

```
✗ catalogo produtos: abaixo de 400ms
  ↳  39% — ✓ 452 / ✗ 679
```

**Análise:** no início do teste, com pouco tráfego, o endpoint responde em cerca de 50 ms. Conforme o throughput total da API sobe, a latência cresce **em degraus**: a mediana fica em torno de 800 ms e, no pico (acima de 100 req/s na API), as respostas chegam a 2,5 s. A latência média de 825,71 ms é mais que o dobro do SLO de 400 ms. É uma degradação **gradual**, proporcional à carga.

---

## Endpoint 2: `GET /search/products` (latência acima do SLO)

**Request realizada** (`test/k6/helpers/api.js`):

```js
export function searchProducts(query) {
  return http.get(`${BASE_URL}/search/products${query}`, {
    tags: { name: 'search_products' },
  });
}
```

Chamada em `scenarios/openCatalog.js` com `searchProducts('?q=notebook')`.

**Métricas medidas:**

```
{ name:search_products }: avg=1.26s min=50.55ms med=2s max=2.02s p(90)=2.01s p(95)=2.01s
```

```
✗ catalogo busca: abaixo de 400ms
  ↳  38% — ✓ 434 / ✗ 697
```

**Análise:** diferente de `/products`, aqui não há valores intermediários. As respostas ficam em cerca de 50 ms ou saltam direto para cerca de 2 s (mediana = 2 s, p90 = 2,01 s). É uma degradação **abrupta**: a partir de um certo patamar de throughput (por volta de 60 req/s na API), o endpoint passa a responder 40 vezes mais devagar. A média de 1,26 s é mais que o triplo do SLO.

---

## Endpoint 3: `POST /orders` (taxa de erros acima do SLO)

**Request realizada** (`test/k6/helpers/api.js`):

```js
export function checkout(token) {
  return http.post(`${BASE_URL}/orders`, null, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { name: 'checkout' },
  });
}
```

Chamada no último passo da jornada de compra (`scenarios/closedShopping.js`), sempre com um carrinho válido (o passo anterior, `POST /cart/items`, teve 100% de sucesso). Ou seja, os erros **não** foram causados por request inválida do teste.

**Métricas medidas:**

```
{ name:checkout }: 85.29%  29 out of 34
✗ pedido: status 201
  ↳  14% — ✓ 5 / ✗ 29
```

**Análise:** a latência do endpoint está boa (média de 57,83 ms), mas **85% dos pedidos falharam** com `503 Falha temporária ao processar a solicitação`. Esse endpoint é o mais sensível de todos: ele começa a falhar com volume baixo de tráfego total na API (já acima de 10 req/s) e, a partir daí, praticamente todos os pedidos falham. Isso mostra que **o endpoint falha rápido em vez de ficar lento**, por isso só uma métrica de erro, e não de latência, consegue pegar esse problema. Para um e-commerce, é o pior endpoint para falhar: é onde a venda é concluída.

---

## Endpoint 4: `GET /orders` (taxa de erros acima do SLO)

**Request realizada** (`test/k6/helpers/api.js`):

```js
export function listOrders(token) {
  return http.get(`${BASE_URL}/orders`, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { name: 'list_orders' },
  });
}
```

Chamada em `scenarios/closedLoginBrowse.js` logo após um login bem-sucedido (100% dos logins passaram), usando o token retornado.

**Métricas medidas:**

```
{ name:list_orders }: 37.50%  15 out of 40
✗ pedidos do usuario: status 200
  ↳  62% — ✓ 25 / ✗ 15
```

**Análise:** assim como o checkout, a latência é baixa (média de 57,93 ms), mas **37,5% das consultas falharam com 503**. A taxa de erro cresce de forma **gradual** junto com o tráfego total da API: nenhuma falha no início do teste e cada vez mais falhas conforme o cenário de modelo aberto aumenta o throughput.

---

## Evidências visuais (web dashboard)

**Visão geral:** taxa de falha subindo junto com o throughput.

![Overview](img/overview.png)

**Timings:** duração das requests passando de 1 s na média e de 2 s no p95 quando a carga aumenta.

![Timings](img/timings.png)

**Summary:** `http_req_duration` com média de 985 ms e `http_req_failed` acima de 1%.

![Summary](img/summary.png)

## Conclusão

| Tipo de degradação | Endpoint |
|---|---|
| Latência gradual | `GET /products` |
| Latência abrupta | `GET /search/products` |
| Erros abruptos | `POST /orders` |
| Erros graduais | `GET /orders` |

Os quatro endpoints degradam de acordo com o **tráfego total** da API, e não só com o volume de chamadas que cada um recebe. Isso fica claro no `POST /orders`: ele recebeu só 34 requests no teste inteiro e mesmo assim falhou em 85% delas, porque o catálogo estava gerando carga alta ao mesmo tempo.

**Recomendação ao time de desenvolvimento:** investigar o tratamento de concorrência e de recursos desses quatro endpoints, priorizando o `POST /orders`, que impacta diretamente a conclusão das vendas. Também vale adicionar monitoramento de latência média e de taxa de erro por endpoint em produção, porque a métrica agregada (1,94% de erros no total) esconde que o checkout está falhando em 85% das vezes.
