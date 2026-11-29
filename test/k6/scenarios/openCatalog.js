// Cenário 3: navegação no catálogo, em modelo ABERTO (carga baseada em
// throughput, não em quantidade de usuários virtuais). O k6 abre quantos
// VUs forem necessários (até o maxVUs configurado) para sustentar a taxa
// de requisições por segundo definida no main.js, independente de cada
// requisição demorar mais ou menos.
//
// Esse cenário não usa Think Time: o modelo aberto já controla
// diretamente o throughput desejado, então uma pausa artificial aqui
// atrapalharia a taxa configurada em vez de simular um usuário real.
import { check } from 'k6';
import { listProducts, searchProducts } from '../helpers/api.js';
import { degradedCatalogResponses } from '../helpers/metrics.js';
import { SLO_MS } from '../helpers/env.js';

export function catalogBrowsing() {
  const productsRes = listProducts();
  const productsOk = check(productsRes, {
    'catalogo produtos: status 200': (r) => r.status === 200,
    [`catalogo produtos: abaixo de ${SLO_MS}ms`]: (r) => r.timings.duration < SLO_MS,
  });
  if (!productsOk) {
    degradedCatalogResponses.add(1, { endpoint: 'products' });
  }

  const searchRes = searchProducts('?q=notebook');
  const searchOk = check(searchRes, {
    'catalogo busca: status 200': (r) => r.status === 200,
    [`catalogo busca: abaixo de ${SLO_MS}ms`]: (r) => r.timings.duration < SLO_MS,
  });
  if (!searchOk) {
    degradedCatalogResponses.add(1, { endpoint: 'search' });
  }
}
