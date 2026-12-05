// BFF + Functions simuladas do projeto final DIO (locadora cloud-native)
// Sem segredos: fila em memória substitui o Service Bus; Key Vault vira config local.
const http = require('http');
const crypto = require('crypto');

const PORT = process.env.PORT || 3001;
const VEICULOS = [
  { modelo: 'Gol', ano: 2022, valorSemana: 320, tempoAluguel: '1 semana' },
  { modelo: 'Fiat Mobi', ano: 2023, valorSemana: 380, tempoAluguel: '1 semana' },
  { modelo: 'HB20', ano: 2024, valorSemana: 450, tempoAluguel: '1 semana' },
];

// "Service Bus" local: fila de locações + fila de pagamentos + log de e-mails
const state = { locacoes: [], paymentQueue: [], emails: [] };

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' });
  res.end(JSON.stringify(body, null, 2));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 100000) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

// Azure Function simulada: RentProcess
function rentProcess(mensagem) {
  return {
    id: crypto.randomUUID(),
    status: 'Confirmada',
    ...mensagem,
    processadoEm: new Date().toISOString(),
    function: 'RentProcess',
  };
}

// Azure Function simulada: PaymentProcess (consumidor de PaymentQueue)
function paymentProcess(locacao) {
  const pagamento = {
    id: crypto.randomUUID(),
    locacaoId: locacao.id,
    valor: locacao.valorSemana,
    status: 'Aprovado',
    metodo: 'Simulado',
    processadoEm: new Date().toISOString(),
    function: 'PaymentProcess',
  };
  state.emails.push({
    id: crypto.randomUUID(),
    para: locacao.email,
    assunto: `Confirmação de locação ${locacao.id}`,
    corpo: `Olá ${locacao.nome}, sua locação do ${locacao.modelo} foi confirmada. Pagamento aprovado: R$ ${locacao.valorSemana.toFixed(2)}.`,
    function: 'EmailNotification',
  });
  return pagamento;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  if (req.method === 'OPTIONS') return json(res, 204, {});

  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!doctype html><html lang="pt-br"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Locadora Cloud-Native DIO</title><style>body{font-family:system-ui;background:#0b1220;color:#e6edf3;margin:0;padding:2rem}main{max-width:760px;margin:auto}input,select,button{font:inherit;padding:.6rem;margin:.3rem 0;width:100%;box-sizing:border-box}button{background:#2563eb;color:#fff;border:0;border-radius:6px;cursor:pointer}pre{background:#111c33;padding:1rem;border-radius:8px;overflow:auto}a{color:#60a5fa}</style></head><body><main><h1>Locadora Cloud-Native</h1><p>Projeto final DIO — BFF + Functions simuladas na camada gratuita do Azure.</p><form id="f"><input id="nome" placeholder="Nome" required><input id="email" type="email" placeholder="E-mail" required><select id="modelo">${VEICULOS.map(v => `<option>${v.modelo}</option>`).join('')}</select><button>Confirmar locação</button></form><pre id="out"></pre><p><a href="/health">/health</a> · <a href="/api/locacoes">/api/locacoes</a> · <a href="/api/pagamentos">/api/pagamentos</a></p></main><script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const body={nome:nome.value,email:email.value,modelo:modelo.value};const r=await fetch('/api/locacao',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});out.textContent=JSON.stringify(await r.json(),null,2)};</script></body></html>`);
  }

  if (p === '/health') return json(res, 200, { status: 'ok', service: 'locadora-cloud-native-dio', camada: 'F1 Free', locacoes: state.locacoes.length, paymentQueue: state.paymentQueue.length, emails: state.emails.length });

  if (p === '/api/veiculos' && req.method === 'GET') return json(res, 200, VEICULOS);

  if (p === '/api/locacao' && req.method === 'POST') {
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { erro: 'JSON inválido' }); }
    const { nome, email, modelo } = body;
    if (!nome || !email || !modelo) return json(res, 400, { erro: 'nome, email e modelo são obrigatórios' });
    const veiculo = VEICULOS.find(v => v.modelo === modelo) || VEICULOS[0];
    // BFF publica na fila (RentProcess consome)
    const mensagem = { nome, email, modelo: veiculo.modelo, ano: veiculo.ano, tempoAluguel: veiculo.tempoAluguel, valorSemana: veiculo.valorSemana, data: new Date().toISOString() };
    const locacao = rentProcess(mensagem);
    state.locacoes.push(locacao);
    // PaymentProcess consome a fila de pagamentos
    state.paymentQueue.push(locacao);
    const pagamento = paymentProcess(locacao);
    return json(res, 200, { mensagem: 'Locação enviada para a fila com sucesso', locacao, pagamento });
  }

  if (p === '/api/locacoes' && req.method === 'GET') return json(res, 200, state.locacoes);
  if (p === '/api/pagamentos' && req.method === 'GET') return json(res, 200, state.paymentQueue.map(l => ({ locacaoId: l.id, valor: l.valorSemana, status: 'Aprovado' })));
  if (p === '/api/notificacoes' && req.method === 'GET') return json(res, 200, state.emails);

  return json(res, 404, { erro: 'Rota não encontrada', rotas: ['/health', '/api/veiculos', '/api/locacao', '/api/locacoes', '/api/pagamentos', '/api/notificacoes'] });
});

server.listen(PORT, () => console.log(`BFF rodando na porta ${PORT}`));
