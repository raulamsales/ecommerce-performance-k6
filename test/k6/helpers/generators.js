// Geração dinâmica de dados únicos, sem depender de biblioteca externa
// (o Faker exige internet para baixar de um CDN, o que nem sempre está
// disponível no ambiente de quem vai rodar o teste).
//
// Combinamos timestamp em milissegundos, o índice do VU (__VU), o número
// da iteração (__ITER) e um número aleatório. Essa combinação garante que
// duas requisições nunca gerem o mesmo e-mail, mesmo rodando em paralelo.
function uniqueSuffix() {
  const random = Math.floor(Math.random() * 1000000);
  return `${Date.now()}_${__VU}_${__ITER}_${random}`;
}

export function randomUser() {
  const suffix = uniqueSuffix();
  return {
    name: `Usuario Teste ${suffix}`,
    email: `usuario.${suffix}@teste.k6.io`,
    password: 'Senha123!',
  };
}
