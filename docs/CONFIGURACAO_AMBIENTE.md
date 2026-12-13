# Configuração de ambiente

A aplicação Next.js, o Compose, o Prisma e os serviços locais do Supabase usam o `.env` da raiz. O [modelo versionado](../.env.example) contém valores públicos e campos vazios para segredos. A recuperação verificou a assinatura das chaves JWT e a consistência das URLs do `.env` local com OAuth desativado. Para gerar um ambiente **novo** a partir do modelo, sem iniciar serviços, use `node scripts/prepare-docker-env.mjs`. Preserve qualquer arquivo real antes de executar esse gerador em outro ambiente.

| Variável | Consumidor e finalidade | Como preencher e efeito da substituição |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | PostgreSQL e serviços internos | Obrigatória para o Compose. O script gera para um volume novo. Num volume inicializado, o valor deve corresponder à senha do banco. |
| `JWT_SECRET` | Supabase Auth e REST | Obrigatória. O script gera junto com as duas chaves abaixo. A substituição invalida tokens e sessões assinados com a chave antiga. |
| `ANON_KEY` | Gateway Kong | Obrigatória. O script assina para o papel `anon`. Ao trocar o JWT, substituir também a chave pública do frontend. |
| `SERVICE_ROLE_KEY` | Serviços internos e Studio | Obrigatória para o stack. O script assina para `service_role`. Guardar no servidor e atualizar os consumidores em conjunto. |
| `DATABASE_URL` | Prisma no host | Necessária para operações no banco via host. O script monta com a senha local e `127.0.0.1:55322`. Ajustar à instância isolada quando usar outra porta. |
| `DATABASE_URL_DOCKER` | Prisma no serviço `migrate` | Obrigatória no Compose. Usa o DNS do serviço `db:5432` e a mesma senha. |
| `NEXT_PUBLIC_SITE_URL` | Next.js e configuração de retorno do Auth | Usar a URL pública da aplicação. O modelo aponta para `http://localhost:3000`. OAuth e links de retorno dependem dessa URL. O QR da ficha também usa esse endereço. Para escanear de outro aparelho, informe a URL HTTPS acessível nesse aparelho e reconstrua a imagem do aplicativo. |
| `NEXT_PUBLIC_SUPABASE_URL` | Cliente Supabase no navegador | Obrigatória. Usar a URL externa do Kong. Em desenvolvimento, `http://localhost:8000`. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Cliente Supabase no navegador | Obrigatória. Na instalação local, usar o valor de `ANON_KEY`. |
| `SUPABASE_INTERNAL_URL` | Cliente Supabase no servidor Next.js | Usar `http://kong:8000` no Compose. No host, apontar para o gateway acessível a partir do Next.js. |
| `GOTRUE_MAILER_AUTOCONFIRM` | GoTrue | Opcional. O modelo facilita testes locais com `true`. Para exigir confirmação em produção, configurar entrega de e-mails e usar `false`. |
| `GOOGLE_AUTH_ENABLED` | GoTrue | Opcional. O modelo usa `false`. Ativar após implementar e validar a entrada OAuth e o callback no aplicativo, com cliente autorizado. |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` | GoTrue | Necessária ao ativar Google. Obter do Google Cloud. Atualizar os domínios e callbacks autorizados se mudar de ambiente. |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` | GoTrue | Necessária ao ativar Google. Recuperar em cofre ou substituir pelo provedor. A rotação exige atualizar o Auth. |

O runtime controla `NODE_ENV`. Portas, regras do Kong e opções de Auth ficam no Compose e no `kong.yml`. O código recuperado guarda PDFs de referência no PostgreSQL e usa simuladores no Device Bridge. Para produção, planejar SMTP, HTTPS, restrições de origem e gestão de segredos antes de liberar acesso.

O `.gitignore` protege os arquivos `.env*` e permite o `.env.example`. Valores antigos identificados no histórico do editor devem ser tratados como credenciais reais e acessados por um canal seguro. Um ambiente local novo funciona sem credenciais do Google.

## Alertas de calibração

O serviço `calibration-alert-worker` do Compose gera os avisos uma vez por minuto. Sem parâmetros de e-mail, o serviço continua preenchendo a caixa do CalibSys. Para ativar e-mail, preencha as duas variáveis abaixo no `.env`, recrie o serviço e habilite o canal para a unidade em **Alertas**.

| Variável | Finalidade | Como preencher |
| --- | --- | --- |
| `ALERT_EMAIL_RESEND_API_KEY` | Autentica o envio pelo Resend | Chave com permissão de envio. Guarde no ambiente do worker. |
| `ALERT_EMAIL_FROM` | Define o remetente | Endereço autorizado pelo Resend, com o domínio validado no provedor. |

A URL do aviso vem de `NEXT_PUBLIC_SITE_URL`. O histórico registra o aceite da API, e o provedor acompanha a entrega ao destinatário. Os testes de desenvolvimento usam respostas simuladas. [API de envio do Resend](https://resend.com/docs/api-reference/emails/send-email) · [Chaves de idempotência do Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)
