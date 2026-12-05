# 🚗 Locadora Cloud-Native — Projeto Final DIO (Microsoft Application Platform)

Aplicação de **aluguel de carros totalmente cloud-native** publicada na **Azure**, seguindo a arquitetura do desafio final do bootcamp [Microsoft_Application_Platform](https://github.com/digitalinnovationone/Microsoft_Application_Platform).

> **Camada gratuita:** Web App `F1 Free` — sem Service Bus pago, sem Cosmos DB, sem Key Vault pago.

🔗 **Aplicação no ar:** https://locadora-cloud-native-diolab.azurewebsites.net

---

## 📌 Entendendo o desafio

O projeto final pede uma solução end-to-end inspirada no diagrama abaixo: tráfego HTTP → DNS → front-end → **BFF** → fila de locações → Azure Functions (`RentProcess`, `PaymentProcess`, `EmailNotification`).

![Arquitetura do desafio DIO](docs/desafio-dio.png)

A imagem foi **recortada** para remover webcam do instrutor, XP/nível, controles do player e dados pessoais — ficou apenas o diagrama de arquitetura.

---

## 🧠 Decisão de arquitetura (racional)

O laboratório original da DIO (`Labs/Lab07/app-locadora-v1/index.js`) usa Service Bus e Key Vault, com uma **string de conexão com chave de acesso fixada no código**. Reproduzir isso significaria:

- publicar uma credencial real no GitHub;
- pagar por Service Bus (camada Standard) e Key Vault.

Para o exercício final na **camada gratuita**, adaptei o desenho mantendo o **fluxo e os papéis**:

| Componente do diagrama | Implementação neste projeto |
|---|---|
| Front RentACar | HTML inline servido pelo próprio Web App (`GET /`) |
| BFF-RentACar Node | `server.js` (Node puro, sem frameworks) |
| RentProcess | função `rentProcess()` — cria a locação confirmada |
| PaymentQueue | fila em memória (`state.paymentQueue`) |
| PaymentProcess | função `paymentProcess()` — aprova o pagamento |
| EmailNotification | função que registra o e-mail de confirmação |
| Key Vault | substituído por configuração via variáveis de ambiente (sem segredo) |

É uma **simulação didática das Functions e da fila**: o contrato HTTP, o payload e a sequência de eventos são os mesmos. Para produção, trocar a fila em memória por Service Bus e o log de e-mail por SendGrid/Communication Services.

---

## 🛠️ Tecnologias

- **Azure App Service** — Web App Linux, runtime `NODE:24-lts`, plano `F1 Free`, região South Africa North
- **Node.js 24** — HTTP nativo (`node:http`), sem dependências externas
- **Azure CLI** — provisionamento e deploy via `az webapp deploy --type zip`
- **GitHub** — repositório com README, código e prints

---

## 📂 Estrutura

```
.
├── server.js              # BFF + Functions simuladas (todas as rotas)
├── package.json           # start: node server.js
└── docs/
    ├── desafio-dio.png        # diagrama da arquitetura (recortado)
    ├── print-health.png       # health check no ar
    ├── print-locacao.png      # locação confirmada
    ├── print-pagamentos.png   # pagamento aprovado
    └── print-notificacoes.png # e-mail de confirmação
```

---

## 🚀 Passo a passo do provisionamento (Azure CLI)

```bash
# 1. conferir conta e plano gratuito
az account show
az appservice plan list --query '[].{name:name,sku:sku.name,tier:sku.tier}' -o table

# 2. criar o Web App no plano Free existente
az webapp create \
  --resource-group DIOLAB001 \
  --plan diolab-apim-plan \
  --name locadora-cloud-native-diolab \
  --runtime "NODE:24-lts" \
  --https-only true

# 3. empacotar e publicar
python3 - <<'PY'
import zipfile
with zipfile.ZipFile('deploy.zip', 'w') as z:
    z.write('server.js', 'server.js')
    z.write('package.json', 'package.json')
PY

az webapp deploy \
  --resource-group DIOLAB001 \
  --name locadora-cloud-native-diolab \
  --src-path deploy.zip \
  --type zip
```

Deploy confirmado: `status: RuntimeSuccessful`, 1 instância, 0 falhas.

---

## 🔌 Endpoints

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/` | Interface web para testar uma locação |
| `GET` | `/health` | Saúde do serviço e contadores |
| `GET` | `/api/veiculos` | Catálogo de veículos |
| `POST` | `/api/locacao` | Cria locação → RentProcess → PaymentQueue → PaymentProcess → EmailNotification |
| `GET` | `/api/locacoes` | Locações processadas |
| `GET` | `/api/pagamentos` | Pagamentos aprovados |
| `GET` | `/api/notificacoes` | E-mails registrados |

### Exemplo de requisição

```bash
curl -X POST https://locadora-cloud-native-diolab.azurewebsites.net/api/locacao \
  -H 'Content-Type: application/json' \
  -d '{"nome":"Percio","email":"teste@example.com","modelo":"HB20"}'
```

Resposta (resumida):

```json
{
  "mensagem": "Locação enviada para a fila com sucesso",
  "locacao": { "id": "...", "status": "Confirmada", "modelo": "HB20", "function": "RentProcess" },
  "pagamento": { "valor": 450, "status": "Aprovado", "function": "PaymentProcess" }
}
```

---

## ✅ Validação no ar

Todos os endpoints testados com `curl` retornaram **HTTP 200**:

![Health check](docs/print-health.png)

![Locação confirmada](docs/print-locacao.png)

![Pagamentos](docs/print-pagamentos.png)

![Notificações](docs/print-notificacoes.png)

---

## 💡 Insights e possibilidades

1. **BFF desacopla o front dos serviços** — o cliente fala uma única rota (`/api/locacao`) e o BFF orquestra as Functions.
2. **Fila desacopla produtor e consumidor** — `RentProcess` publica em `PaymentQueue`; `PaymentProcess` consome sem conhecer o BFF.
3. **Segredos nunca no código** — o lab original fixava a chave do Service Bus no `index.js`. Na versão final, nada sensível é versionado.
4. **Camada gratuita ensina arquitetura** — dá para demonstrar o fluxo completo sem cobrança; a evolução natural é Service Bus + Key Vault + SendGrid quando houver orçamento.
5. **Observabilidade** — `/health` expõe contadores simples; em produção viraria Application Insights + alertas.

---

## 📮 Entrega na DIO

Use o link deste repositório no botão **“Entregar projeto”** da plataforma.

---

**Termos técnicos:** *BFF* = Backend for Frontend, API que adapta chamadas para o cliente; *F1 Free* = camada gratuita do App Service; *Function* = função serverless acionada por evento; *PaymentQueue* = fila de pagamentos; *zip deploy* = publicação de pacote no Azure.
