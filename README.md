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

### 3. Rodar o teste

A partir da raiz deste repositório:

```bash
k6 run test/k6/main.js
```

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
| Thresholds | `test/k6/main.js`, no bloco `thresholds`, cobrindo o SLO geral de latência (`http_req_duration p(95)<400ms`), taxa de erro, métricas customizadas e thresholds segmentados por cenário e por endpoint (tags `scenario` e `name`). |
| Geração dinâmica de dados para cadastros | `helpers/generators.js`, função `randomUser()`, usada em `closedShopping.js` para gerar um nome, e mail e senha únicos a cada iteração (combina timestamp, VU, iteração e número aleatório). |
| Reaproveitamento de dados de outra request | Em `closedShopping.js`, o token retornado pelo login é guardado em `const token` e reaproveitado nas chamadas de listar produtos, adicionar ao carrinho e fechar o pedido. O mesmo padrão aparece em `closedLoginBrowse.js` (token do login reaproveitado na consulta de pedidos). |
| Variáveis de ambiente | `helpers/env.js`, lendo tudo via `__ENV` com valores padrão, usadas em `main.js` para configurar VUs, taxa do modelo aberto, think time e o SLO. |
| Leitura de massa de dados (Shared Array / Data Driven Test) | `scenarios/closedLoginBrowse.js`, constante `usuariosLogin`, que usa `SharedArray` para carregar `data/usuarios_login.json` uma única vez e compartilhar entre todos os VUs. |
| Uso da função setup | `main.js`, função `setup()`: confirma que a API está de pé (`GET /status`), cadastra os usuários da massa de dados (necessário porque o armazenamento é em memória e reseta a cada `npm start`) e busca uma amostra de produtos para servir de apoio aos VUs. O retorno de `setup()` é recebido como parâmetro em `shopping(data)` e repassado para `shoppingJourney(data)`. |
| Criação de métricas customizadas | `helpers/metrics.js`: `checkout_duration` e `cart_add_duration` (Trend), `login_success_rate` (Rate) e `degraded_catalog_responses` (Counter). |
| Carga com modelo fechado | Cenários `compra_modelo_fechado` e `login_massa_dados_fechado` em `main.js`, usando o executor `ramping vus` (carga baseada na quantidade de usuários virtuais). |
| Carga com modelo aberto | Cenário `catalogo_modelo_aberto` em `main.js`, usando o executor `ramping arrival rate` (carga baseada em um throughput alvo de requisições por segundo, independente de quantos VUs isso exija). |
| Modularização de testes | Cada cenário vive no seu próprio arquivo dentro de `scenarios/`, a configuração de ambiente, geradores, métricas e chamadas HTTP ficam isoladas em `helpers/`, e `main.js` só importa e organiza tudo. |

## SLO

O SLO definido para este projeto é latência de até 400ms, verificado em `http_req_duration p(95)` global e também por endpoint (`name:list_products`, `name:search_products`).

## Bônus: endpoints com degradação encontrados

Rodando o cenário de modelo aberto contra o catálogo (e observando os demais cenários rodando ao mesmo tempo), foram identificados 4 endpoints com comportamento degradado conforme a taxa de requisições da API sobe:

1. `GET /products`: latência cresce de forma gradual conforme o throughput aumenta. Já em um teste rápido com poucos VUs, o p95 saltou de uma faixa baixa para cerca de 200ms (contra uma mediana de 50ms nos outros endpoints), evidenciado pela métrica `http_req_duration{name:list_products}`.
2. `GET /search/products`: latência salta de forma abrupta quando o throughput ultrapassa um certo patamar (em vez de crescer aos poucos como em `/products`). Para observar esse salto claramente é preciso rodar com `OPEN_MODEL_RATE` mais alto (por exemplo `-e OPEN_MODEL_RATE=20`), já que ele só aparece acima de um throughput mais alto.
3. `POST /orders`: mesmo com poucas requisições simultâneas a esse endpoint especificamente, assim que o tráfego total da API sobe (por causa dos outros cenários rodando ao mesmo tempo), a taxa de erro (503) desse endpoint dispara. Isso ficou evidente no check `pedido: status 201`, que teve queda brusca de sucesso assim que o cenário de catálogo começou a gerar carga adicional na API.
4. `GET /orders`: segue um padrão parecido ao de `/products`, só que aumentando a chance de erro em vez de latência, conforme o throughput total sobe.

O ponto importante aqui é que a degradação reage ao tráfego total da API, não apenas às chamadas feitas diretamente a cada endpoint. É por isso que basta rodar a suíte completa (os três cenários juntos, como o `main.js` já faz) para evidenciar os quatro.

## Prazo

Entrega até 13 de dezembro de 2026, às 23h59m59s.
