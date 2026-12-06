// Проверка сборки URL для T-Invest API.
// Запуск: node scripts\check-url.js
//
// Смысл: адрес REST-метода T-Invest выглядит так —
//   https://invest-public-api.tbank.ru/rest/tinkoff.public.invest.api.contract.v1.UsersService/GetAccounts
// Имя сервиса присоединяется к пакету через ТОЧКУ, а слэш стоит только перед
// именем метода. Любое отклонение даёт 404, поэтому проверяем итог явно.

const API_HOST = 'https://invest-public-api.tbank.ru';
const API_PREFIX = '/rest';
const API_PACKAGE = 'tinkoff.public.invest.api.contract.v1';

const methodUrl = (service, method) =>
  `${API_HOST}${API_PREFIX}/${API_PACKAGE}.${service}/${method}`;

const cases = [
  ['UsersService', 'GetAccounts'],
  ['OperationsService', 'GetPortfolio'],
  ['InstrumentsService', 'Shares'],
  ['InstrumentsService', 'Currencies'],
];

let failed = 0;
for (const [service, method] of cases) {
  const url = methodUrl(service, method);
  // Пакет и сервис разделены точкой; слэш только один — перед методом
  const ok =
    url.includes(`/${API_PACKAGE}.${service}/${method}`) &&
    !url.includes('v1/') &&
    !url.includes('v1./') &&
    !url.includes('/.');
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${url}`);
}

console.log(failed === 0 ? '\nВсе адреса собраны верно' : `\nОшибок: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
