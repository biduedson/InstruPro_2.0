# API de integrações v1

Em **Integrações**, um administrador seleciona a unidade, define o nome, a validade e os recursos de leitura e copia a chave emitida. A validade pode ser de 1 a 180 dias, e a revogação impede novas chamadas com a chave. Para trocar uma chave, emita outra com as permissões necessárias, atualize o consumidor e revogue a anterior.

Todas as rotas usam o prefixo `/api/v1/integracoes`. Envie a credencial no cabeçalho `Authorization: Bearer`. Use HTTPS fora do ambiente local e guarde a chave no cofre da integração. O CalibSys exibe o segredo uma vez e armazena apenas o resumo criptográfico. [OWASP REST Security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)

| Método e caminho | Permissão | Dados disponíveis |
| --- | --- | --- |
| `GET /instrumentos` | `instrumentos:read` | Identificador, TAG, descrição, área, fabricante, modelo, variável, unidade de medida, estado operacional, datas de calibração e último resultado. |
| `GET /calibracoes` | `calibracoes:read` | Identificadores da calibração e do instrumento, número do certificado, data de execução, resultado e erro máximo. Inclui apenas registros liberados. |
| `GET /ordens-servico` | `ordens-servico:read` | Identificadores, número, título, instrumento, prioridade, prazo, estado e vínculo com a calibração. |

O parâmetro `limit` aceita 1 a 100, com padrão 25. A resposta contém `items`, `next_cursor` e `request_id`. Na primeira chamada, omita `cursor`. Nas seguintes, reutilize `next_cursor` em `cursor` até que ele seja nulo. A ordenação usa os identificadores dos registros, e o filtro de unidade vem da credencial.

```bash
curl --header "Authorization: Bearer ${CALIBSYS_INTEGRATION_TOKEN}" \
  "${CALIBSYS_URL}/api/v1/integracoes/instrumentos?limit=25"
```

## Reprocessamento e auditoria

As operações v1 são de leitura. Após falha transitória, repita a chamada com o mesmo cursor. Em `429` ou `503`, aguarde o `Retry-After`. Salve o cursor depois de processar a página e consolide os registros pelo identificador para tolerar chamadas repetidas. Cada nova sincronização pode reiniciar a leitura para incluir alterações ocorridas durante a paginação.

| HTTP | Significado |
| --- | --- |
| 200 | Página consultada, inclusive quando estiver vazia. |
| 400 | Parâmetros de paginação inválidos. |
| 401 | Credencial ausente, inválida, vencida ou revogada. |
| 403 | Credencial válida sem a permissão exigida pelo recurso. |
| 404 | Recurso inexistente na versão v1. |
| 429 | Limite de 60 chamadas por credencial na janela de um minuto. |
| 503 | Serviço temporariamente indisponível. |

A tela **Integrações** mostra as últimas 50 chamadas registradas na unidade. Para correlacionar uma chamada, use o `X-Request-Id`. Chamadas atendidas e recusas por escopo têm registro próprio. O primeiro excesso da janela é registrado e os seguintes reutilizam seu identificador. A auditoria da unidade também registra emissão e revogação. Os registros operacionais guardam metadados da chamada, sem a credencial ou o conteúdo retornado.
