# Fluxo de evolução do InstruPro

Este diário resume as entregas realizadas. O plano geral `PLANO_IMPLEMENTACAO_INSTRUPRO_4.0.md` detalha as próximas etapas.

## Etapa 0 — Linha de base

- Conferimos o build da aplicação, lint, checagem de tipos e validação do esquema Prisma.
- Em um PostgreSQL descartável, registramos três calibrações fictícias, verificamos a separação entre contas, a imutabilidade das calibrações e restauramos o backup em outra base de teste.
- Reproduzimos a falha que motivou a correção: uma aprovação retroativa podia substituir a situação de uma reprovação mais recente.

## Etapa 1 — Primeira entrega

| Mudança | Como funciona agora |
| --- | --- |
| Data operacional | Dashboard, instrumentos, planejamento, relatórios e calibração usam o dia de `America/Sao_Paulo`. A ação de gravação e o banco validam a data de execução com esse mesmo fuso. |
| Decisão metrológica | A prévia, o certificado e o relatório usam uma função que segue a ordem de cálculo do PostgreSQL para somar erro absoluto e incerteza, ambos em percentual da faixa. O banco continua gravando a decisão. |
| Histórico retroativo | Uma execução anterior à mais recente entra no histórico sem substituir a situação e os vencimentos do instrumento. No mesmo dia, continua valendo a última gravação, conforme a regra anterior. |

A migração foi testada na base de restauração, com registros fictícios já existentes. A aplicação das novas regras a um ambiente de uso depende de aplicar a migração pelo fluxo do projeto. A correção vale para lançamentos novos e preserva as situações e os históricos já gravados. Eventuais divergências antigas precisam de conferência antes de qualquer atualização.

## Como verificar

Em `E:\InstruPro_2.0`:

```powershell
npm.cmd run lint -- --quiet
npx.cmd --no-install tsc --noEmit
npm.cmd run db:validate
npm.cmd run build
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/operational-date.test.mjs scripts/calibration-rules.test.mjs
.\scripts\verify-calibration-baseline.ps1
```

O último comando usa Docker e a imagem `postgres:16`, sem expor portas. Ele reproduz o caso original, testa o backup e a restauração e confere o comportamento após a migração.

## Homologação no navegador

Em uma instalação local isolada, aplicamos as três migrações pelo Prisma e entramos no Chrome com uma conta fictícia. Para reproduzir o teste, cadastre um instrumento de 0 a 100 bar, com tolerância de 1%, e informe incerteza de 0,5 bar nos cinco pontos de cada direção.

1. Registre uma execução quatro dias atrás com erro de 0,5 bar, outra ontem com erro de 1 bar e, por último, uma execução retroativa de dois dias atrás com erro de 0,5 bar.
2. Confira as decisões na prévia e após salvar. A aprovação retroativa deve aparecer no histórico, e o instrumento deve continuar reprovado, com a data da aprovação original.
3. Abra o certificado e exporte **Calibrações realizadas** em PDF e Excel. Os dois arquivos baixados continham os números dos três certificados.

## Cadastro de instrumentos

- Cadastro e edição agora aceitam resolução na unidade do instrumento, criticidade, responsável pelo instrumento e estado operacional. Os campos são opcionais e podem ser limpos.
- A ficha mostra os quatro campos. A listagem separa **Estado operacional** de **Calibração**. Exemplo: um instrumento pode estar bloqueado para uso e continuar em dia na calibração.
- A migração adiciona as colunas sem preencher valores em cadastros antigos ou reescrever certificados. Os testes conferiram gravação, limpeza, validação e isolamento por proprietário em PostgreSQL descartável.

## Fechamento da Etapa 1

- O cadastro reúne TAG, KKS opcional, planta e área/setor. A ficha mostra os eventos de cadastro, movimentação, troca de identificação do equipamento, mudança de faixa ou estado e manutenção. O banco registra data, conta responsável e valores anteriores e novos, quando aplicável.
- O histórico é gravado junto com a mudança e fica disponível ao proprietário. Eventos de instrumentos excluídos ficam retidos no banco. O usuário continua podendo editar o perfil, mas a atribuição de papéis fica reservada à administração do banco.
- A operação usa o fuso de São Paulo. Registros retroativos entram no histórico e não substituem execução mais recente. No mesmo dia, vale a sequência de gravação. Uma reprovação não apaga a última data aprovada.
- A leitura atual é manual. Referência, indicação, erro bruto e incerteza expandida usam a unidade do instrumento. O percentual da faixa é calculado separadamente para erro absoluto e incerteza. `max_error` guarda o maior valor combinado na fase decisória, sem arredondar antes da comparação com a tolerância percentual. As Left tem prioridade quando existe.
- O formulário sugere unidades por grandeza e sinais de saída, com suporte às unidades já usadas. O sinal de 4–20 mA é registrado em mA e exibido como evidência complementar no fluxo atual. Conversões automáticas e eventual regra de aceite elétrico dependem de aprovação da metrologia.

**Validação:** testes TypeScript e PostgreSQL cobriram datas, tolerância, pontos extras, rejeição retroativa, empate no mesmo dia, histórico e permissões. Na homologação em Chrome, com seis migrações aplicadas no banco isolado, editamos o cadastro, conferimos os valores anteriores e novos, registramos manutenção e verificamos que os três certificados mantiveram a faixa histórica e apareceram no PDF e no Excel.

## Etapa 2 — Cadastro de padrões de referência

- A área **Padrões de referência** permite cadastrar e editar identificação, fabricante, modelo, série, grandeza, faixa, resolução, incerteza, localização e estado.
- A ficha registra revisões de certificado com emissor, datas, faixa certificada, incerteza, escopo, resultados, rastreabilidade e link HTTPS opcional. Cada revisão fica preservada e acessível ao proprietário.
- Testes de aplicação e banco conferiram datas, valores numéricos, revisões independentes, bloqueio de duplicatas e isolamento por proprietário. No Chrome, cadastrei um padrão, registrei duas revisões e alterei o estado para Suspenso. A migração rodou apenas em bancos de teste.

## Etapa 2 — Revisão do padrão na calibração

- O formulário apresenta revisões compatíveis com a data de execução, a grandeza, a unidade e toda a faixa do instrumento. Quando cadastrada, a revisão exige que o padrão esteja ativo e que a sua faixa também cubra o instrumento.
- O banco valida novamente e salva a identificação, a faixa, a incerteza, a vigência e a rastreabilidade da revisão junto da calibração. A ficha do certificado consulta esses valores históricos.
- O fluxo atual vincula uma revisão para toda a calibração e preserva o registro em texto livre, sem validação de vigência ou cobertura para referências digitadas.
- Os testes em PostgreSQL descartável confirmaram as datas-limite, rejeições de unidade e faixa incompatíveis, padrão suspenso e preservação do histórico após editar o cadastro. No Chrome, selecionei e salvei uma revisão na data do vencimento e conferi sua exibição no certificado gerado.

## Etapa 2 — Exceções e invalidação de revisões

- Administradores podem autorizar o uso de uma revisão vencida da própria conta, com justificativa obrigatória. A calibração guarda o motivo, a conta e o horário da autorização. Emissão futura, revisão invalidada, padrão inativo e incompatibilidade de grandeza, unidade ou faixa continuam bloqueados.
- Na ficha do padrão, um administrador pode invalidar uma revisão com motivo registrado. A ficha mostra data, autoria e calibrações vinculadas, com links para os certificados. A invalidação bloqueia novas utilizações e conserva os registros históricos.
- A migração e as regras de autorização foram verificadas em um PostgreSQL descartável com dados fictícios. No Chrome, registrei uma exceção para uma revisão vencida, invalidei a revisão e conferi a calibração afetada e a remoção do seletor.

## Etapa 2 — Anexos dos certificados de referência

- A ficha do padrão permite anexar um PDF de até 5 MB a cada revisão, inclusive revisões já cadastradas. O anexo fica ligado àquela revisão e pode ser baixado pela conta proprietária.
- O upload valida tamanho e cabeçalho do arquivo. O banco mantém os bytes originais e impede substituir ou remover o anexo por operações comuns. Os links externos HTTPS continuam disponíveis.
- Testes em PostgreSQL descartável confirmaram persistência, rejeição de arquivos fora dos limites, imutabilidade e isolamento entre contas. No Chrome, enviei um PDF fictício e conferi que o download devolveu os mesmos bytes do original.

## Etapa 2 — Tratativas das calibrações afetadas

- Ao invalidar uma revisão, cada calibração vinculada aparece com análise pendente. Na ficha do padrão, o proprietário registra o responsável, a tratativa e um link HTTPS opcional para a evidência.
- O administrador pode concluir a análise como **Sem impacto**, **Recalibração necessária** ou **Retirada do certificado necessária**. A decisão registra a ação indicada. A calibração original e seu certificado são preservados.
- As tratativas guardam histórico, data e autoria. O banco impede alterações diretas, evita duplicar reenvios idênticos e mantém a decisão final fechada. No Chrome, registrei uma análise com evidência e concluí como Recalibração necessária. A ficha manteve as duas entradas e o resultado original.

## Etapa 3 — Procedimentos versionados

- A área **Procedimentos** permite cadastrar código e título, depois definir grandeza, unidade, faixa, método, critério de aceitação e responsável técnico no rascunho.
- Um administrador pode aprovar e publicar o rascunho salvo quando todos os campos técnicos estão completos. A publicação registra conta e horário e preserva a revisão. A próxima revisão começa com uma cópia da versão anterior.
- Os testes em PostgreSQL descartável verificaram permissões, registros separados por conta, rejeição de dados incompletos, proteção contra edição desatualizada e preservação de revisões publicadas. No Chrome, publiquei duas revisões e conferi que cada uma manteve seu método e o registro da aprovação.

## Etapa 3 — Configuração das medições por revisão

- O rascunho permite escolher pontos em percentual da faixa, sentidos ascendente e descendente, repetições e fases As Found/As Left. A ficha publicada mostra a combinação e o total de leituras.
- A validação exige pontos distintos de 0 a 100%, pelo menos um sentido e uma fase, e repetições inteiras. O total de até 100 leituras usa o limite da calibração atual. O rascunho seguinte herda a configuração. Publicações anteriores à mudança mantêm os dados históricos. No Chrome, publiquei um plano de 12 leituras e alterei a repetição na próxima revisão. A primeira manteve sua configuração.
- Na integração do item 4, a revisão publicada vai determinar os pontos e as combinações exigidas. Cada leitura será identificada por ponto, sentido, fase e repetição. O banco usará a faixa da execução para converter os percentuais e preservará o caminho atual para calibrações sem revisão vinculada.

## Etapa 3 — Cálculos de referência e orçamento de incerteza

- No rascunho do procedimento, é possível registrar a unidade de entrada, a origem ou distribuição, a magnitude e a sensibilidade de cada componente. As opções incluem incerteza padrão, semilargura retangular ou triangular e incerteza expandida de certificado com fator de origem.
- O formulário apresenta uma prévia. O banco recalcula e armazena o resultado na revisão. Para componentes independentes, a incerteza combinada é a raiz da soma dos quadrados das contribuições, e a expandida é o produto pelo fator de abrangência. [JCGM 100:2008, seções 4 a 6](https://www.bipm.org/documents/20126/2071204/JCGM_100_2008_E.pdf)
- Os casos de referência usam indicação menos referência para o erro, o sinal oposto para a correção, diferença absoluta das médias dos sentidos para histerese, desvio-padrão amostral para repetibilidade e maior desvio da reta dos extremos para linearidade. Essas duas últimas medidas exigem amostras suficientes.
- Neste bloco, os cálculos servem de referência e o orçamento fica no procedimento. A regra de decisão usada pelas calibrações existentes continua a mesma. A metrologia precisa confirmar o modelo e os componentes aplicáveis à execução. No Chrome, confirmei dois orçamentos publicados com valores diferentes. O PostgreSQL preservou os dois.

## Etapa 3 — Execução com revisão publicada

- Em **Calibrações**, selecione uma revisão publicada com plano compatível com a grandeza, a unidade e a faixa do instrumento. O formulário monta as leituras por ponto, sentido, fase e repetição. O cadastro também aceita tensão, corrente e resistência elétrica. O registro manual segue disponível.
- O banco confere a grade e guarda a revisão executada, o plano, o orçamento, o padrão e seu certificado quando vinculados, as condições ambientais e o resultado definitivo. A decisão usa a incerteza informada na execução e a tolerância do instrumento. Com As Left, essa fase define o resultado.
- O histórico, o certificado e o relatório usam os dados gravados na execução. No Chrome, registrei seis leituras em um instrumento de corrente e conferi a primeira revisão no certificado depois de publicar a segunda. Os procedimentos de uso real precisam de validação pela metrologia.

## Etapa 3 — Rascunhos e conclusão de calibrações

- Em **Calibrações**, use **Salvar rascunho** com dados parciais e **Retomar rascunho** para continuar. Cada salvamento verifica a versão, para evitar que outra aba sobrescreva trabalho mais recente.
- A digitação manual segue disponível. Em **Importar leituras capturadas**, cole o JSON na unidade do instrumento, revise os pontos e confirme as indicações. O certificado e o relatório mostram a fonte e a hora da captura. A incerteza expandida continua informada na execução.
- **Concluir calibração** valida as leituras, grava o resultado, atualiza o instrumento conforme as regras do banco e fecha o rascunho na mesma transação. Se a validação falhar, a última versão salva do rascunho é preservada. Reenviar a mesma conclusão retorna o mesmo registro. O fluxo foi verificado no Chrome com um rascunho que combinou leitura importada e digitação manual.

## Etapa 4 — Contrato das leituras do Device Bridge

- O contrato TypeScript/Zod identifica a leitura, o dispositivo, a sessão e a versão do adaptador. Cada leitura informa a grandeza, o papel de referência ou indicação, o protocolo, o transporte, a qualidade e os valores e unidades originais e normalizados. O vínculo com o rascunho inclui fase, sentido, ponto e repetição quando houver destino. Leituras inválidas podem registrar a falha com valor normalizado nulo.
- O horário de recepção vem do sistema. O horário do dispositivo é informado separadamente e pode ser nulo. Quando a política autorizar a retenção, o contrato carrega os bytes originais em Base64 e exige uma data de expiração. O prazo e a rotina de descarte dependem da política de retenção definida no plano.
- Os testes verificam o vínculo com a grade, as duas unidades, os horários, os estados de qualidade e a integridade dos bytes. A calibração continua sendo a fonte da decisão metrológica.

## Etapa 4 — Adaptadores, sessão e normalização

- Os adaptadores são registrados por identificação e versão. A sessão abre, fecha e reconecta o transporte. Cada reconexão abre uma nova sessão, e uma falha no fechamento pode ser tratada antes de abrir outra conexão.
- O adaptador de simulador interpreta mensagens JSON. A sessão guarda a medida original e converte para a unidade do instrumento quando há uma regra compatível. Conversões que exigem dados do processo, como vazão mássica para volumétrica ou percentual de nível para comprimento, ficam sem valor normalizado. As conversões de pressão e temperatura seguem as referências do NIST. [Fatores de conversão](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9) · [Temperatura](https://www.nist.gov/pml/owm/si-units-temperature)
- No teste com transporte em memória, uma indicação compatível chegou até a revisão da calibração. A revisão confere o vínculo e a grade, e devolve uma indicação candidata à confirmação. A decisão permanece no fluxo de calibração.

## Etapa 4 — Tela de dispositivos

- Em **Dispositivos**, cadastre ou selecione um simulador de pressão, temperatura ou corrente. Escolha o papel de referência ou indicação e use os controles para testar a conexão, ler, desconectar ou reconectar.
- A tela mostra a fonte, os valores original e normalizado, o horário do dispositivo, a última comunicação, a estabilidade e a qualidade. O simulador reproduz leituras normais, instáveis, atrasadas, quadros inválidos e perda de conexão.
- Os perfis e os últimos 100 eventos de conexão, falha, descarte ou reconexão ficam no navegador, separados por conta. No Chrome, conferi a persistência após recarregar a página, a separação entre contas, a remoção de um simulador e a tela em largura de celular. Os testes da tela usam leituras sintéticas.

## Etapa 4 — Revisão de leituras para calibração

- Em **Dispositivos**, capture uma indicação do simulador, selecione um rascunho de homologação e clique em **Revisar última leitura**. O servidor confere a conta e sugere o ponto sem indicação mais próximo. **Usar esta leitura** grava somente a indicação e a origem no ponto proposto. **Rejeitar leitura** guarda o motivo.
- O banco recalcula a conversão do simulador e verifica papel, grandeza, unidade, faixa, resolução e horários. Na homologação, a janela de recebimento é de 30 segundos, o atraso permitido do relógio do dispositivo é de 15 segundos e a tolerância para horário adiantado é de 5 segundos. Com resolução cadastrada, os incrementos são conferidos a partir do início da faixa.
- O histórico fica no banco por conta. Reenvios recuperam a revisão original e incrementam o contador. Quadros instáveis, atrasados, inválidos, fora da faixa ou congelados ficam registrados com o motivo do bloqueio. Mudanças posteriores no rascunho exigem uma nova captura.

## Etapa 4 — Homologação do simulador até o certificado

- No Chrome, executei uma revisão publicada com duas repetições no ponto de 25% da faixa de 0 a 5 bar. O simulador forneceu 125 kPa por leitura, convertidos para 1,25 bar. Confirmei uma indicação antes da perda de conexão e outra após reconectar.
- Testei reenvio, atraso, instabilidade, quadro inválido e rejeição com motivo. O reenvio foi contado uma vez e as demais ocorrências ficaram registradas sem preencher o ponto. Após informar U de 0,01 bar por leitura, a decisão persistida foi **Aprovado**, com índice máximo de avaliação de 0,2% da faixa. O certificado exibiu a revisão e a origem das duas indicações.
- O ensaio usou uma conta sintética e um banco descartável. A suíte SQL agora também cobre o fechamento da calibração com origem simulada e o bloqueio de novas leituras depois da conclusão.

## Etapa 5 — Matriz inicial do equipamento físico

- **Computador observado** — Windows 11 24H2, build 26100. A enumeração local exibiu a porta padrão COM1 com `msports.inf`, versão `10.0.26100.1150`. A associação dessa porta ao equipamento de bancada está pendente. [Versões do Windows 11](https://learn.microsoft.com/windows/release-health/windows11-release-information)
- **Equipamento a identificar** — Fabricante, modelo, revisão do manual de comunicação e versão de firmware instalada na unidade de bancada. O modelo e o firmware definem quais instruções do manual se aplicam.
- **Compatibilidade a verificar** — Interface física e cabo ou conversor, sistema operacional na bancada, driver compatível e sua versão, protocolo e parâmetros, escala e unidade. Para USB serial, primeiro confira se o Windows reconhece o conjunto. Use um driver oficial específico se a documentação ou o teste mostrar que ele é necessário. [Driver serial USB do Windows](https://learn.microsoft.com/pt-br/windows-hardware/drivers/usbcon/usb-driver-installation-based-on-compatible-ids)

## Etapa 5 — Catálogo de referência

- O catálogo reúne 33 candidatos documentados em várias grandezas. Como ainda não há equipamento físico disponível, CPG2500, Promag W 400 e Keysight 34461A ficam como referências iniciais para simular leitura serial, Modbus e SCPI por rede. [Catálogo do Device Bridge](CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md)

## Etapa 5 — Catálogo na aplicação e bancada CPG2500

- **Dispositivos → Catálogo de equipamentos** mostra os 33 modelos da lista documentada e permite buscar por nome, grandeza ou protocolo. Cada entrada mantém seus links oficiais e o status físico pendente.
- A tela **Bancada CPG2500** usa o conjunto Mensor e a saída com pressão e unidade. Web Serial foi escolhido para o primeiro diagnóstico por permitir selecionar a porta no navegador. O adaptador envia só a consulta de leitura e apresenta a indicação original e convertida em bar. A simulação usa o mesmo decodificador. [Manual oficial, operação remota](https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg2500_en_um.pdf#page=52) · [Web Serial](https://developer.chrome.com/docs/capabilities/serial/)
- O perfil do CPG2500 inclui configuração, cabo e campos de firmware e driver a confirmar. No Chrome, conferi os 33 resultados, a busca e a leitura de 125 kPa convertida em 1,25 bar. Uma porta emulada confirmou que a bancada envia apenas a consulta de leitura. O ensaio com a unidade física fica pendente. [Ficha e catálogo](CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md)

## Etapa 5 — Ensaios simulados do CPG2500

- Em **Bancada CPG2500**, selecione um cenário e use **Simular leitura**. Com a sessão aberta, **Ler pressão** permite alternar entre respostas fragmentadas, pressão zero, pressão negativa, atraso, quadro inválido, ausência de resposta e perda de conexão. A bancada mostra a origem e o tempo da leitura.
- O simulador usa o mesmo transporte e decodificador da porta serial. Os testes confirmam a recuperação com **Reconectar** e o descarte da resposta de uma sessão encerrada. No Chrome, confirmei a recuperação e, após um timeout, usei **Continuar com entrada manual** para salvar um rascunho de calibração.
- A ficha inclui o roteiro para comparar a indicação com o visor, confirmar cabo, driver, escala e unidade e registrar o aceite do técnico. O ensaio físico do item 4 fica pendente. [Roteiro de bancada](CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md#roteiro-de-aceite-físico-do-cpg2500)

## Etapa 5 — Bancada Modbus do Promag W 400

- Em **Dispositivos → Catálogo de equipamentos → Bancada Promag W 400**, escolha o cenário e clique em **Simular leitura**. A leitura normal mostra 125 L/min e 7,5 m³/h. No Chrome, conferi a leitura normal, vazão zero e reversa, CRC inválido, exceção, NaN, unidade não suportada, ausência de resposta e uma nova leitura válida após a falha.
- O simulador consulta os registros de unidade e vazão volumétrica por Modbus RTU e aplica a ordem de bytes de fábrica. As leituras ficam no painel de diagnóstico. A ficha registra a configuração simulada e o que conferir no equipamento físico. [Ficha Promag W 400](CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md#ficha-inicial-de-comunicação-do-promag-w-400)

## Etapa 5 — Bancada SCPI do Keysight 34461A

- Em **Dispositivos → Catálogo de equipamentos → Bancada Keysight 34461A**, escolha um cenário e use **Simular leitura**. A leitura normal mostra 0,125 V e 125 mV. No Chrome, conferi os sete cenários, incluindo sobrecarga, resposta incompleta e uma nova leitura válida após timeout.
- Cada simulação abre uma sessão de diagnóstico com uma amostra de tensão contínua. O decodificador interpreta uma resposta textual da consulta READ? e a leitura fica no painel. [Ficha Keysight 34461A](CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md#ficha-inicial-de-comunicação-do-keysight-34461a)

## Etapa 6 — Prévia de importação de instrumentos

- Em **Instrumentos → Importar instrumentos**, abra um CSV UTF-8 ou Excel (.xlsx) de até 2 MB, com cabeçalhos na primeira linha e até 500 registros e 64 colunas por aba. No Excel, selecione a aba. Confira as sugestões de mapeamento e clique em **Validar arquivo**.
- A prévia aplica as regras do cadastro, sinaliza a linha de origem, tags repetidas ou cadastradas, células inválidas e campos obrigatórios ausentes. Aceita datas no Excel e nas formas DD/MM/AAAA e AAAA-MM-DD, além de decimais com vírgula ou ponto sem separador de milhar. Formate como texto as tags com zeros à esquerda. Use valores em lugar de fórmulas nas colunas mapeadas.
- A planilha é lida no navegador. A página consulta as tags da conta para detectar duplicidades e apresenta os dados e as pendências sem gravar instrumentos. No Chrome, conferi o ajuste manual do mapeamento CSV, a escolha de aba do Excel e a ausência de novas gravações.

## Etapa 6 — Confirmação do lote de inventário

- Depois de **Validar arquivo**, clique em **Confirmar lote** para cadastrar as linhas aptas. O servidor revalida os dados, e o banco verifica se alguma tag passou a existir depois da prévia. As linhas rejeitadas ficam no comprovante, e o cadastro anterior da tag é preservado.
- O banco grava os instrumentos aceitos e o comprovante na mesma transação. **Abrir comprovante do lote** mostra o resultado por linha na conta que confirmou a importação. Se a comunicação falhar, repita **Confirmar lote** na mesma tela para recuperar o resultado. No Chrome, confirmei um lote misto, reabri o comprovante e verifiquei que dois reenvios simultâneos registraram o novo instrumento uma única vez.

## Etapa 6 — Prévia de medições em CSV e Excel

- Em **Calibrações**, salve ou retome um rascunho. Na seção de medidas, abra **Prévia de medições em CSV ou Excel**, selecione o arquivo e confira o mapeamento das colunas. Use a unidade do instrumento. Para horários sem fuso, confira o deslocamento selecionado. O padrão é UTC−03:00.
- A prévia usa fase, sentido e referência na grade manual. Em uma revisão publicada, usa fase, sentido, ponto e repetição, e compara a referência quando informada. O painel indica erros por linha, destinos repetidos, pontos já preenchidos e unidades divergentes. No Chrome, conferi a prévia dos dois formatos e confirmei que as leituras e a versão do rascunho foram preservadas.

## Etapa 6 — Confirmação de medições no rascunho

- Depois de validar o arquivo, clique em **Confirmar medições**. Salve primeiro eventuais edições no formulário. O banco confirma a versão do rascunho, a unidade e os destinos das indicações. A prévia indica as linhas que ficarão de fora. Pontos já preenchidos são preservados.
- As indicações aceitas e o registro do lote são gravados na mesma transação. Cada indicação guarda a origem com arquivo, linha e hora de captura. Um reenvio do mesmo lote recupera o resultado registrado. Uma versão alterada em outra sessão exige reabrir e validar novamente. No Chrome, confirmei a origem após reabrir o rascunho e verifiquei que dois reenvios simultâneos aplicaram a leitura uma única vez.

## Etapa 6 — Preparação do piloto BLE

- O WIKA PEW-1000 entrou no catálogo como candidato para testar leitura industrial por BLE. O protocolo do fabricante identifica o valor e a unidade por GATT. O mapa de leitura direta do CPG1500 segue pendente.
- O roteiro registra os atributos de pressão, a diferença entre as edições do manual sobre a ordem dos bytes, a avaliação do Chrome no Windows e os casos de simulação. A ordem de bytes do equipamento físico precisa ser verificada com a WIKA ou em bancada. [Preparação BLE](PREPARACAO_BLE_DEVICE_BRIDGE.md)

## Etapa 6 — Bancada BLE simulada do PEW-1000

- Em **Dispositivos → Catálogo de equipamentos**, busque **PEW-1000** e abra **Bancada PEW-1000**. Escolha a ordem dos bytes, clique em **Simular conexão** e depois em **Ler pressão**. Big-endian e little-endian mostram 1,25 bar no cenário normal. O painel exibe a unidade original e a conversão para bar.
- A bancada reproduz falhas de seleção, pareamento e descoberta GATT, respostas inválidas e perda de conexão. No Chrome, conferi o acesso pelo catálogo, as duas ordens de bytes, a conversão de MPa para bar e uma nova leitura após **Reconectar**. As leituras ficam no diagnóstico. A conexão física e a ordem de bytes da unidade real continuam pendentes. [Preparação BLE](PREPARACAO_BLE_DEVICE_BRIDGE.md)

## Etapa 7 — Modelos e consultas de referência

- O **Vaisala Indigo520 com BARO-1** entrou no catálogo como referência para pressão barométrica por Modbus TCP. O roteiro registra variante, endereço do registrador, unidade, ordem das palavras e respostas esperadas.
- A referência para HART é o **Rosemount 3051 de 4–20 mA**, com **Viator USB** como modem candidato. O roteiro registra a identificação e a consulta da variável primária. A combinação de equipamento, modem e driver ainda precisa de validação física. [Preparação Modbus TCP e HART](PREPARACAO_MODBUS_TCP_HART_DEVICE_BRIDGE.md)

## Etapa 7 — Bancada Modbus TCP simulada do Indigo520

- Em **Dispositivos → Catálogo de equipamentos**, busque **Indigo520** e abra **Bancada Indigo520**. Clique em **Simular conexão** e **Ler pressão**. A leitura normal exibe 1.013,25 hPa e 101,325 kPa.
- O simulador reúne respostas em partes e confere a transação, o protocolo, a unidade Modbus e o comprimento. Também reproduz exceção, medida indisponível, timeout e perda da conexão. Use **Reconectar** para repetir a leitura após uma interrupção. No Chrome, conferi a navegação pelo catálogo, as duas unidades, a resposta em partes e uma leitura válida após timeout. [Perfil do Indigo520](PREPARACAO_MODBUS_TCP_HART_DEVICE_BRIDGE.md#modbus-tcp--vaisala-indigo520-com-baro-1)

## Interface — Botões e ícones

- As ações usam o componente Button com altura padrão de 40 px, variante compacta para tabelas e ícones Lucide acompanhados dos rótulos. O padrão abrange os módulos operacionais, exportações e login.

## Etapa 7 — Bancada HART simulada do Rosemount 3051

- Em **Dispositivos → Catálogo de equipamentos**, busque **Rosemount 3051** e abra a bancada. O comando 1 simulado lê a pressão primária, com 125 kPa ou 1,25 bar no exemplo. A tela permite testar respostas inválidas, pressão fora dos limites e reconexão após timeout. [Preparação Modbus TCP e HART](PREPARACAO_MODBUS_TCP_HART_DEVICE_BRIDGE.md)

## Etapa 8, item 1 — Papéis e permissões por conta

- **Administrador** e **Técnico** executam as operações atuais nos dados da própria conta. Os perfis legados de usuário mantêm o acesso de Técnico. Publicar procedimentos, autorizar exceções e invalidar revisões continuam restritos ao Administrador.
- **Revisor, Aprovador, Auditor e Leitura** consultam os dados e anexos da própria conta. A aplicação informa o modo de consulta e o servidor e o banco bloqueiam operações de escrita nesses módulos. Todos podem editar os dados pessoais do perfil. A atribuição de papéis é feita pela administração do banco.
- A RLS mantém os registros e PDFs isolados pelo proprietário. A matriz de compartilhamento por organização/unidade e a associação das contas aos escopos dependem de aprovação. Os fluxos de revisão e aprovação independentes entram no item 2.

## Etapa 8, item 1 — Proposta de acesso por empresa e unidade

- A proposta é vincular cada conta a unidades por convite administrativo, com papel por vínculo. Um técnico trabalha nos instrumentos e calibrações das unidades atribuídas. Revisor, Aprovador, Auditor e Leitura consultam dados dessas unidades. Os atos de revisão e aprovação entram no item 2.
- A empresa reúne suas unidades. O administrador de uma unidade gerencia o acesso àquela unidade. A administração da empresa pode gerenciar suas unidades, com acesso definido à parte da administração global do sistema.
- Instrumentos e calibrações ficam vinculados à unidade de trabalho. PDFs e outros anexos seguem o acesso ao registro de origem. Padrões e procedimentos começam restritos à unidade. Cadastro da empresa, planta e área já existentes continuam como dados descritivos. A autorização usa vínculos e identificadores confirmados.
- O acervo atual fica na conta do dono até que a unidade de destino seja confirmada. A transferência preserva autoria, versões e snapshots, verifica TAGs e códigos repetidos e leva os registros relacionados juntos. Rascunhos e importações em andamento entram após conferência.
- Depois da aprovação, implementar os vínculos, validar o escopo no servidor e no banco e testar com duas empresas e duas unidades na mesma empresa. O teste deve conferir listagens, abertura por link direto, gravações, PDFs, retirada de acesso e preservação do histórico.

## Etapa 8, item 1 — Cadastro de empresas, unidades e convites

- A regra por unidade foi aprovada. Em **Empresas e unidades**, a administração do sistema pode cadastrar uma empresa com a primeira unidade. Quem criou a empresa pode adicionar outras unidades e convidar administradores locais.
- O administrador precisa do ID de conta exibido na mesma tela do convidado. O convite aparece para essa conta aceitar com o papel escolhido. O administrador de uma unidade pode convidar usuários operacionais e de consulta para a própria unidade. A revogação retira o acesso ao cadastro da unidade.
- As políticas de acesso do cadastro isolam empresas, unidades e convites. Os dados operacionais seguem com propriedade individual até a migração por unidade.

## Etapa 8, item 1 — Inventário por unidade

- Em **Instrumentos**, selecione o inventário pessoal ou uma unidade cujo convite foi aceito. Administradores e técnicos da unidade podem cadastrar, editar, excluir e registrar manutenção. Perfis de consulta podem abrir o inventário e o histórico. A exportação de inventário usa a unidade selecionada.
- A TAG é única em cada inventário. O histórico guarda o autor da mudança, mesmo quando a edição é feita por outro membro. O banco bloqueia gravações fora do papel e consultas após a revogação.
- Instrumentos existentes continuam pessoais. Importações, Dashboard, Planejamento, Calibrações e relatórios gerais seguem no escopo pessoal nesta entrega.

## Etapa 8, item 1 — Transferência do instrumento pessoal

- Abra a ficha de um instrumento pessoal, expanda **Transferir para uma unidade**, escolha o destino e confirme. A operação exige permissão de escrita no inventário pessoal e na unidade escolhida. O cadastro, o histórico e a autoria são preservados, e a transferência fica registrada como evento.
- O banco bloqueia TAG repetida no destino e instrumentos com calibrações ou rascunhos. A operação é atômica. Os registros relacionados ficam no escopo pessoal enquanto aguardam a migração conjunta.

## Etapa 8, item 1 — Calibrações por unidade

- Em **Calibrações**, escolha a unidade. Administradores e técnicos podem criar um rascunho e concluir a calibração de um instrumento daquela unidade. O banco registra o escopo e a conta executante, conserva a faixa e as medições usadas na decisão e rejeita formulários de um escopo antigo.
- O rascunho pode ser retomado pelo autor enquanto ele tiver permissão de escrita. Os membros ativos da unidade podem consultar o histórico e abrir o certificado concluído.
- O fluxo por unidade usa leituras manuais e campos de texto para padrão, rastreabilidade e procedimento. As integrações de leitura, os anexos de referência e os documentos versionados permanecem no escopo pessoal. As calibrações e rascunhos preexistentes seguem na conta de origem.

## Etapa 8, item 1 — Transferência com calibrações e rascunhos manuais

- Na ficha de um instrumento pessoal, expanda **Transferir para uma unidade**, escolha o destino e marque **Incluir calibrações e rascunhos** quando houver histórico. Só uma conta com permissão de escrita na origem e no destino pode confirmar.
- A operação transfere o cadastro, o histórico e as calibrações concluídas em uma transação. Autoria, número do certificado, medições, decisão e referências registradas na emissão são preservados. O catálogo de padrões, procedimentos e PDFs originais fica na origem.
- O autor pode retomar seu rascunho manual na unidade enquanto tiver permissão de escrita. Na primeira versão dessa entrega, rascunhos com referências ou leituras do inventário pessoal ainda bloqueavam a transferência.
- O histórico fica visível a membros ativos do destino. O banco rejeita TAG duplicada, gravações com a versão anterior do rascunho e tentativas fora do escopo permitido.

## Etapa 8, item 1 — Retomada de rascunhos com evidências

- Na unidade de destino, escolha **Calibrações → Retomar rascunho**. Somente o autor com permissão de escrita retoma a execução, com o certificado de referência, a revisão de procedimento e as indicações que já estavam vinculados.
- O autor pode preencher manualmente as leituras que faltam e concluir na unidade. O certificado preserva as referências, medições e origens aplicadas. Padrões, procedimentos, lotes, revisões de leitura e arquivos originais continuam sob as permissões da origem.
- O banco rejeita novos vínculos pessoais em rascunhos da unidade, reaproveitamento das evidências em outra execução e troca de valores importados com a origem antiga. A validade dos documentos continua sendo conferida na conclusão.

## Etapa 8, item 2 — Revisão, aprovação e trilha de decisões

- Em **Unidades**, o administrador pode exigir revisão e aprovação nas novas calibrações. A opção começa desativada. Alterá-la vale para registros futuros.
- Em **Calibrações**, selecione a unidade e abra **Revisão e aprovação**. O revisor confere os dados e as medições, registra a decisão e informa o motivo. O aprovador pode liberar o certificado ou rejeitar a calibração com justificativa.
- Executor, revisor e aprovador devem ser contas distintas. As datas do instrumento e a emissão do certificado só são atualizadas quando o registro é liberado. A decisão metrológica calculada continua registrada separadamente da aprovação administrativa.
- A trilha registra envio, revisão, aprovação ou rejeição com estado anterior e novo, identidade, horário e motivo. A trilha aceita apenas novos registros.

## Etapa 8, item 2 — Auditoria de atividade

- Em **Unidades → Auditoria**, consulte sua atividade pessoal. Proprietários, administradores da unidade e auditores com vínculo ativo podem consultar os eventos da unidade.
- A trilha registra alterações na política de revisão, concessão e revogação de vínculos, mudanças críticas em instrumentos, invalidação de referência e publicação de procedimento. O registro conserva identidade, data e valores alterados, preservando o escopo no momento do evento.
- Abertura de certificado pela interface, solicitação de impressão ou PDF de referência e preparação de relatórios em PDF ou Excel também geram eventos. A preparação é registrada antes que o arquivo fique disponível. O salvamento do arquivo no dispositivo depende do navegador.
- A trilha aceita acréscimos. A retenção inicial é integral no banco e em seus backups, sem expurgo automático. Uma política de descarte futura precisa definir prazo e responsável antes de permitir exclusões.

## Etapa 8, item 3 — Bloqueio e avaliação de impacto

- Em **Unidades → Bloqueio por reprovação**, o administrador pode ativar a política. Ela começa desativada e vale para reprovações que entrarem no histórico liberado a partir da ativação.
- Uma reprovação liberada abre uma não conformidade e muda o estado operacional do instrumento para **Bloqueado** na mesma transação. Consulte o estado no inventário, na ficha e nas exportações. O sistema mantém o instrumento disponível para diagnóstico, manutenção e nova calibração.
- Em **Não conformidades**, selecione a unidade e registre produtos, processos, áreas e responsáveis afetados. A ocorrência preserva a data da reprovação e a última calibração válida anterior, se encontrada. Área e responsável são preenchidos inicialmente a partir do registro histórico.
- Uma nova calibração aprovada ou a desativação da política não retiram um bloqueio em aberto. A política, a abertura e a avaliação ficam registradas na auditoria.

## Etapa 8, item 4 — Tratamento e encerramento

- Em **Não conformidades → Abertas → Tratamento e verificação de eficácia**, registre contenção, causa raiz, ações corretivas e preventivas, responsável, prazo e evidências. Informe a data ao concluir as ações.
- Depois da avaliação de impacto e da conclusão do tratamento, um administrador da unidade registra a verificação de eficácia. A calibração liberada mais recente precisa estar aprovada, ser posterior à falha e ter sido executada na data de conclusão das ações ou depois. Uma reprovação posterior em revisão impede o encerramento.
- O caso passa para **Encerradas**, com justificativa, certificado do reteste e evento de auditoria. O instrumento recupera o estado anterior quando o último caso é encerrado. Um bloqueio manual anterior continua vigente.

## Etapa 8, item 4 — Análise de não conformidades

- Em **Não conformidades → Análise**, selecione a unidade e o período. Veja reprovações e taxas por modelo, fabricante e área registrados na calibração liberada.
- Reincidência indica duas ou mais ocorrências no mesmo instrumento no período, inclusive as encerradas. A deriva mostra a maior variação do erro médio por ponto e ciclo entre calibrações liberadas consecutivas e comparáveis, com links para os certificados.
- A deriva usa o As Found atual e o As Left anterior quando disponível. A tela também pode comparar com a calibração imediatamente anterior ao início do período. O indicador serve para análise e o intervalo de calibração continua definido pela política vigente.

## Etapa 9, item 1 — Calendário de planejamento

- Em **Planejamento → Calendário**, escolha o inventário pessoal ou uma unidade autorizada. Use os filtros de área, criticidade, situação, variável e busca e navegue pelos meses.
- Cada vencimento abre a ficha do instrumento. A visão **Lista** mantém o cronograma completo, incluindo instrumentos sem data. PDF e Excel do calendário seguem o mês e os filtros exibidos.
- As duas visões usam a regra de situação do dashboard e a data operacional de São Paulo.

## Etapa 9, item 1 — Ordens de serviço

- Em **Planejamento → Ordens de serviço**, selecione a unidade e abra uma ordem com instrumento, prioridade e prazo. O administrador atribui um executor com vínculo ativo.
- O executor inicia o serviço, registra o relato e seleciona uma calibração liberada de sua autoria para o mesmo instrumento. Outro administrador pode aprovar ou devolver a ordem com justificativa.
- Os anexos PDF, PNG e JPEG ficam disponíveis somente na unidade. A ordem conserva o histórico das ações e o vínculo com o certificado. Cancelamentos e aprovações encerram as alterações.

## Etapa 9, item 2 — Alertas de vencimento

- Em **Alertas → Configurar alertas da unidade**, o administrador ativa a caixa, escolhe a antecedência, a repetição e os destinatários de vencimento e escalonamento. O sistema usa a data operacional de São Paulo e preserva a classificação de vencimento do dashboard.
- Cada pessoa consulta e marca como lidos seus próprios avisos. Em **Entregas da unidade**, o administrador acompanha fila, tentativas, falhas e respostas do provedor.
- O e-mail é opcional e usa contas com endereço confirmado. O registro indica o aceite do provedor. As tentativas foram verificadas com respostas simuladas.

## Etapa 9, item 3 — Emissão e revisão de certificados

- Em **Certificados**, escolha o inventário e selecione uma calibração liberada. A numeração das novas calibrações usa uma sequência global do banco. O número inclui o ano da execução e permanece o mesmo nas revisões.
- Em **Assinatura e revisões**, assine com a conta autenticada. Na unidade, o administrador ou aprovador ativo pode assinar. No inventário pessoal, o titular com permissão de escrita pode assinar. Uma nova revisão aceita nota complementar e exige justificativa.
- Cada revisão guarda o conteúdo técnico, o signatário, seu papel, a data, a justificativa e a impressão digital SHA-256. A aplicação confere a integridade ao abrir ou imprimir a revisão. O PDF de impressão mostra o identificador do conteúdo armazenado.
- O registro original e as revisões anteriores continuam acessíveis. A revisão acrescenta informações ao documento e mantém os resultados da medição registrados na calibração.

## Etapa 9, item 4 — Autenticidade e revisões substituídas

- Em **Certificados → Consulta de autenticidade**, um responsável autorizado pode liberar a consulta de uma revisão assinada. O código e o link aparecem na impressão quando ativos.
- A consulta por código mostra número, revisão, data da assinatura, situação e SHA-256. O conteúdo técnico é consultado no inventário com as permissões existentes. A consulta pública confere a integridade do conteúdo registrado.
- Uma revisão anterior aparece como **Substituída** e continua no histórico. Cada publicação vale para uma única revisão. Revogar invalida o código anterior e publicar novamente cria outro código.

## Etapa 9, item 5 — Relatórios e exportações

- Em **Relatórios e histórico**, selecione o inventário pessoal ou uma unidade autorizada, o relatório e os filtros. A prévia, o PDF e o Excel usam os mesmos registros, indicadores e referências.
- O período usa a data de execução no histórico, nas tendências e nos padrões utilizados. Nos relatórios de instrumentos e ordens, usa o vencimento ou prazo. Área, variável e criticidade do histórico vêm do registro da execução.
- A prévia é paginada e os arquivos incluem todas as páginas das seções filtradas. As ordens de serviço usam a unidade selecionada e mostram o certificado vinculado. Os padrões vêm dos registros das execuções e distinguem referência vinculada de informação manual.

## Etapa 10, item 1 — QR Code e acesso por unidade

- Em **Instrumentos → Ficha**, abra ou baixe o QR Code em PNG. Ele aponta para o identificador da ficha e mantém o destino durante o login. A ficha mostra a próxima calibração e o histórico paginado de calibrações liberadas, com links para os certificados.
- O teste com duas organizações e três unidades confirmou papéis por unidade, tags iguais com identidades distintas, permissões de leitura e revogação. A transferência explícita preserva o identificador, a próxima data e o histórico no novo escopo.
- Para abrir o QR em outro aparelho, configure a URL do CalibSys para o endereço HTTPS acessível nesse aparelho. O ambiente local continua com a URL de desenvolvimento configurada.

## Etapa 10, item 2 — API de integrações v1

- Em **Integrações**, um administrador gera e revoga credenciais de uma unidade e escolhe as permissões de leitura. O segredo aparece apenas na emissão.
- A API v1 consulta instrumentos, calibrações liberadas e ordens de serviço. O escopo vem da credencial, e as respostas usam campos definidos por recurso e páginas de até 100 registros.
- O limite é de 60 chamadas por minuto e por credencial. A tela registra os resultados das chamadas, e o manual orienta a retomar a leitura pelo cursor. [Manual da API](docs/API_INTEGRACOES.md)

## Etapa 10, item 3 — Rascunhos offline

- Em **Calibrações → Rascunhos offline**, desbloqueie a fila com uma frase local e salve a cópia no navegador. A tela aberta continua disponível para anotar e salvar durante a queda de conexão.
- Ao reconectar, sincronize a cópia. O servidor evita operações repetidas, confere acesso e documentos e preserva a versão mais recente em caso de conflito. A conclusão depende da conexão. [Como usar e validar](docs/CALIBRACAO_OFFLINE.md)

## Etapa 10, item 4 — Agente local do Device Bridge

- O agente Windows consulta pressão do CPG2500 pela porta COM e pode gerar um CSV para a prévia de medições do rascunho. O diagnóstico simulado identifica a origem e só imprime JSON.
- O empacotador lê a versão do Git e assina o manifesto. O gerenciador confere o emissor e os arquivos, instala por usuário e permite voltar à versão anterior. [Manual do agente](docs/DEVICE_BRIDGE.md)

## Etapa 10, item 5 — Piloto técnico e recuperação

- Em dois PostgreSQL 17 descartáveis, o backup recuperou calibrações, revisões de certificado, anexo, auditoria e recibos offline. O ensaio simulou a perda da origem e confirmou que uma gravação posterior fica fora do ponto restaurado.
- O roteiro cobre cópias, retenção, retorno de versão e o checklist de aceite técnico. [Piloto e recuperação](docs/PILOTO_OPERACIONAL.md)

## Homologação do software e retorno de versão

- No navegador, contas fictícias exercitaram cadastro, As Found e As Left, revisão e aprovação independentes, certificado assinado e acesso ao anexo por unidade.
- A aplicação acessou a cópia restaurada e voltou temporariamente ao commit `89ddd36` com o esquema atual. A versão anterior gravou novos dados e a versão atual voltou a consultá-los. [Resultados da homologação](docs/PILOTO_OPERACIONAL.md)

## Fechamento da homologação de software

- Definimos a política de backup de desenvolvimento e homologação, com cópia diária, retenção de 7 cópias diárias e 4 semanais e restauração de conferência. [Política e roteiro](docs/PILOTO_OPERACIONAL.md)

## Próximo marco

Homologar com dados autorizados e equipamento físico e confirmar com os responsáveis a política para o ambiente real. A publicação do agente depende da chave de distribuição.
