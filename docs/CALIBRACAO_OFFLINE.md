# Rascunhos de calibração offline

1. Com internet e sessão ativa, abra **Calibrações** no inventário desejado. Em **Rascunhos offline**, crie ou informe a frase secreta local. Use uma frase longa e exclusiva em um dispositivo particular.
2. Selecione o instrumento, preencha a execução e clique em **Salvar cópia neste navegador**. Mantenha a tela aberta para editar sem conexão. Cada rascunho tem uma cópia pendente, atualizada quando você salva de novo.
3. Ao reconectar, clique em **Sincronizar** na cópia. Se fechar o navegador, volte com internet, entre na mesma conta e inventário e desbloqueie a fila para retomar. Após sincronizar, retome a versão da lista de rascunhos do servidor.
4. Em caso de conflito, abra o rascunho do servidor para consultar a versão atual. Você também pode revisar a cópia como uma nova execução ou excluí-la após conferir os dados. A conclusão e a emissão de certificados dependem de conexão.

## Acesso e retenção

- A fila tem até 8 cópias por conta e inventário neste navegador. O conteúdo fica criptografado com AES-GCM e uma chave derivada da frase com PBKDF2. A frase e a chave ficam em memória durante o desbloqueio. Use HTTPS ou localhost com Web Crypto e Web Locks. [Web Crypto e derivação de chaves](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey)
- Bloqueie a fila ou clique em **Limpar dados offline deste inventário** antes de emprestar o computador. Excluir dados do navegador ou perder a frase impede a recuperação da cópia. A fila protege cópias em repouso. Quem controla a origem ou o navegador com a fila aberta pode acessar os dados. [OWASP sobre armazenamento no navegador](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)
- O servidor revalida conta, permissão, instrumento, versão, padrão e procedimento antes de gravar. Uma operação reenviada após perda de resposta devolve o recibo original. Se o acesso ao inventário mudar, a cópia permanece criptografada localmente e pode ser excluída. Se o inventário deixar de aparecer na conta, a remoção pode ser feita nas configurações de dados do site no navegador, o que limpa as filas da origem.
- Rascunhos transferidos com evidências pessoais seguem o fluxo online. O banco mantém identificador, hash e versão dos recibos offline para deduplicação, sem duplicar o conteúdo da calibração. Não há configuração nova de ambiente.

## Validar

- Abra uma execução, desligue a rede com a tela aberta, salve uma cópia e retome. Reconecte, sincronize e abra a versão do servidor.
- Salve uma cópia de rascunho existente, altere a versão no servidor em outra sessão e tente sincronizar. Confira a mensagem de conflito e a preservação de ambas as versões.
- Rode `node --test scripts/offline-calibration-vault.test.mjs` e execute `scripts/offline-calibration-drafts.sql` em PostgreSQL de teste com as migrations aplicadas. O cenário SQL usa dados sintéticos e rollback.
