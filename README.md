# Teste de Performance com K6 (API de eCommerce)

Projeto de conclusão da disciplina de Automação de Testes de Performance (PGATS 2026 03), usando a API de eCommerce disponibilizada pelo professor Tiago:
https://github.com/tiagotaq/ecommerce_performance_lab_api

## Como rodar

### 1. Subir a API

```bash
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git
cd ecommerce_performance_lab_api
npm install
npm start
```

A API sobe em `http://localhost:3000`. O armazenamento é só em memória, então todo reinício do `npm start` reseta os dados.

### 2. Instalar o k6

https://k6.io/docs/get_started/installation/

### 3. Rodar o teste (com o web dashboard)

A partir da raiz deste repositório:

```bash
k6 run test/k6/main.js
```

Para gerar o **web dashboard** e exportar o relatório HTML ao final da execução:

PowerShell:
```powershell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="relatorio.html"; $env:K6_WEB_DASHBOARD_PERIOD="2s"; k6 run test/k6/main.js
```

Git Bash / Linux / macOS:
```bash
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=relatorio.html K6_WEB_DASHBOARD_PERIOD=2s k6 run test/k6/main.js
```

Durante a execução o dashboard fica disponível em `http://localhost:5665`. Ao final, o arquivo `relatorio.html` é gerado na raiz do projeto. Uma execução de referência está salva em `docs/relatorio.html`.

> Observação: os thresholds por endpoint **devem falhar** nos endpoints com degradação proposital da API. Isso é esperado e é justamente a evidência do bônus (o k6 encerra com código de saída diferente de zero por esse motivo).

É possível ajustar o teste por variáveis de ambiente (todas opcionais, com valor padrão):

```bash
k6 run test/k6/main.js \
  -e BASE_URL=http://localhost:3000 \
  -e CLOSED_MODEL_VUS=10 \
  -e LOGIN_SCENARIO_VUS=5 \
  -e OPEN_MODEL_RATE=15 \
  -e THINK_TIME_MIN=1 \
  -e THINK_TIME_MAX=3 \
  -e SLO_MS=400
```

## Estrutura do projeto

```
test/k6/
  main.js                     Entrada do teste: options, thresholds, setup()
  helpers/
    env.js                    Variáveis de ambiente
    generators.js             Geração dinâmica de dados únicos
    metrics.js                Métricas customizadas
    api.js                    Chamadas HTTP usadas pelos cenários
  scenarios/
    closedShopping.js         Cenário 1: compra completa, modelo fechado
    closedLoginBrowse.js      Cenário 2: login com massa de dados, modelo fechado
    openCatalog.js            Cenário 3: catálogo, modelo aberto
  data/
    usuarios_login.json       Massa de dados usada no cenário 2
```

## Onde cada conceito foi aplicado

| Conceito pedido | Onde foi aplicado |
|---|---|
| Rampup e rampdown (stages) | `test/k6/main.js`, nos três cenários dentro de `scenarios.*.stages`. Cada um sobe a carga aos poucos (rampup), sustenta por um tempo e desce (rampdown). |
| Think Time (sleep) | Função `thinkTime()` em `scenarios/closedShopping.js` e `scenarios/closedLoginBrowse.js`, chamada entre cada passo do fluxo do usuário. Usa `Math.random()` para variar entre `THINK_TIME_MIN` e `THINK_TIME_MAX` segundos. O cenário de modelo aberto (`openCatalog.js`) propositalmente não usa think time, pois o próprio executor de throughput já controla a taxa de chegada. |
| Checks | Em todos os três arquivos de cenário, usando a função `check()` para validar status code, presença de token, lista não vazia, total do pedido etc. |
| Thresholds | `test/k6/main.js`, no bloco `thresholds`, aplicando o SLO do enunciado (latência média `avg<400ms` e até 1% de erros) no geral e separado por endpoint (tag `name`), além de thresholds nas métricas customizadas. |
| Geração dinâmica de dados para cadastros | `helpers/generators.js`, função `randomUser()`, usada em `closedShopping.js` para gerar um nome, e-mail e senha únicos a cada iteração (combina timestamp, VU, iteração e número aleatório). |
| Reaproveitamento de dados de outra request | Em `closedShopping.js`, o token retornado pelo login é guardado em `const token` e reaproveitado nas chamadas de listar produtos, adicionar ao carrinho e fechar o pedido. O mesmo padrão aparece em `closedLoginBrowse.js` (token do login reaproveitado na consulta de pedidos). |
| Variáveis de ambiente | `helpers/env.js`, lendo tudo via `__ENV` com valores padrão, usadas em `main.js` para configurar VUs, taxa do modelo aberto, think time e o SLO. |
| Leitura de massa de dados (Shared Array / Data Driven Test) | `scenarios/closedLoginBrowse.js`, constante `usuariosLogin`, que usa `SharedArray` para carregar `data/usuarios_login.json` uma única vez e compartilhar entre todos os VUs. |
| Uso da função setup | `main.js`, função `setup()`: confirma que a API está de pé (`GET /status`), cadastra os usuários da massa de dados (necessário porque o armazenamento é em memória e reseta a cada `npm start`) e busca uma amostra de produtos para servir de apoio aos VUs. O retorno de `setup()` é recebido como parâmetro em `shopping(data)` e repassado para `shoppingJourney(data)`. |
| Criação de métricas customizadas | `helpers/metrics.js`: `checkout_duration` e `cart_add_duration` (Trend), `login_success_rate` (Rate) e `degraded_catalog_responses` (Counter). |
| Carga com modelo fechado | Cenários `compra_modelo_fechado` e `login_massa_dados_fechado` em `main.js`, usando o executor `ramping-vus` (carga baseada na quantidade de usuários virtuais). |
| Carga com modelo aberto | Cenário `catalogo_modelo_aberto` em `main.js`, usando o executor `ramping-arrival-rate` (carga baseada em um throughput alvo de requisições por segundo, independente de quantos VUs isso exija). |
| Modularização de testes | Cada cenário vive no seu próprio arquivo dentro de `scenarios/`, a configuração de ambiente, geradores, métricas e chamadas HTTP ficam isoladas em `helpers/`, e `main.js` só importa e organiza tudo. |

## SLO

Conforme o enunciado, o SLO vale para todos os endpoints da API:

- Latência/duração **média** das requests de até **400ms** (`http_req_duration avg<400`)
- Até **1%** de erros da aplicação (`http_req_failed rate<0.01`)

Os dois critérios estão configurados em `main.js` tanto no geral quanto por endpoint (`{name:list_products}`, `{name:search_products}`, `{name:checkout}`, `{name:list_orders}`, `{name:auth_login}`, `{name:add_to_cart}`). Assim, o próprio resumo do k6 aponta com ✗ quais endpoints violaram o SLO.

## Bônus: endpoints com degradação encontrados

As evidências completas (request realizada, trecho do código, métricas medidas versus SLO e prints) estão em [`docs/EVIDENCIAS.md`](docs/EVIDENCIAS.md), e o relatório HTML da execução em [`docs/relatorio.html`](docs/relatorio.html).

Na execução de referência, **4 endpoints** violaram o SLO:

| Endpoint | Métrica violada | Medido | SLO |
|---|---|---|---|
| `GET /products` | Latência média | 825,71 ms | ≤ 400 ms |
| `GET /search/products` | Latência média | 1,26 s | ≤ 400 ms |
| `POST /orders` | Taxa de erros | 85,29% | ≤ 1% |
| `GET /orders` | Taxa de erros | 37,50% | ≤ 1% |

Os demais endpoints (`POST /auth/login` e `POST /cart/items`) ficaram dentro do SLO na mesma execução. A saída completa do terminal está em [`docs/resultado.txt`](docs/resultado.txt).

A degradação reage ao tráfego total da API, não apenas às chamadas feitas diretamente a cada endpoint. Por isso o `main.js` roda os três cenários ao mesmo tempo, e o cenário de modelo aberto eleva o throughput em degraus para evidenciar os problemas.

## Prazo

Entrega até 13 de dezembro de 2026, às 23h59m59s.
