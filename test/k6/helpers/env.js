// Centraliza a leitura de variáveis de ambiente (flag -e do k6).
// Cada valor tem um default, então o teste roda mesmo sem nenhuma flag.
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
export const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@ecommerce.local';
export const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || '123456';

export const THINK_TIME_MIN = Number(__ENV.THINK_TIME_MIN || 1);
export const THINK_TIME_MAX = Number(__ENV.THINK_TIME_MAX || 3);

export const CLOSED_MODEL_VUS = Number(__ENV.CLOSED_MODEL_VUS || 10);
export const LOGIN_SCENARIO_VUS = Number(__ENV.LOGIN_SCENARIO_VUS || 5);
export const OPEN_MODEL_RATE = Number(__ENV.OPEN_MODEL_RATE || 15);

export const SLO_MS = Number(__ENV.SLO_MS || 400);
