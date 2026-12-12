# Catálogo de referência do Device Bridge

Pesquisa documental de 11/12/2026. Os 35 candidatos foram escolhidos pela variedade de grandezas e interfaces e pela disponibilidade de fontes oficiais. O catálogo registra variantes de interesse para desenvolvimento com simuladores. A versão de firmware, os acessórios e o driver instalado ficam para a unidade de bancada. O status atual de cada candidato é **documentado, com teste físico pendente**.

## Pressão

- **WIKA/Mensor CPG2500** — Indicador de precisão. Consultas por RS-232 ou USB serial, com conjuntos Mensor e SCPI selecionáveis. [Manual, capítulo 7](https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg2500_en_um.pdf#page=52)
- **Additel ADT761** — Calibrador automático. RS-232 DB9; o guia de comandos diferencia leitura de pressão, faixa e estabilidade. [Manual de comandos](https://additel.com/download/programming_commands/761/Programming%20Commands%20for%20761.pdf)
- **Fluke 2271A** — Calibrador industrial. Manual de programação com consultas e comandos de controle. A faixa depende do módulo de pressão instalado. [Manual de programação](https://media.fluke.com/b07c4e04-0b90-4c57-b9ae-b10a004d60f2_original%20file.pdf) · [Opções de módulos](https://www.fluke.com/en-gb/product/calibration-tools/pressure-calibrators/fluke-2271a)
- **WIKA CPG1500** — Manômetro digital. A configuração documentada distingue Bluetooth clássico de BLE. Confirmar o perfil de comunicação da unidade antes de projetar a leitura direta. [Manual, Bluetooth](https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg1500_en_de.pdf#page=20)
- **WIKA PEW-1000** — Sensor industrial de pressão com BLE e documentação GATT. Candidato ao piloto de leitura, com ordem dos bytes a confirmar por firmware. [Produto](https://www.wika.com/pt-br/pew_1000.WIKA) · [Protocolo BLE](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=16)
- **Vaisala Indigo520 com BARO-1** — Transmissor Ethernet na variante com módulo barométrico opcional. Candidato a leitura de pressão absoluta por Modbus TCP, com mapa publicado pelo fabricante. [Módulo BARO-1](https://docs.vaisala.com/r/M212290EN-L/en-US/GUID-4AB2BA40-7AC3-408B-9D98-33600011BA67/GUID-C4A3825D-786D-405B-A54A-361D138F0D99) · [Mapa dos registradores](https://docs.vaisala.com/r/M212287EN-AJ/en-US/GUID-04EFD27A-4F40-461F-BED8-021C8B7971F6/GUID-ACC3FE13-F195-4948-87E6-7ED4AF0E577A/GUID-1C3CF7FA-0375-40C6-8616-2F2FEB00F196?contentId=94p3snVQYTckcS4hBx_iXw)
- **Emerson Rosemount 3051** — Variante de transmissor 4–20 mA com HART. Candidato para leitura com interface HART de bancada. Conferir revisão do dispositivo e do protocolo. [Manual HART](https://www.emerson.com/is/content/emerson/en/measurement-instrumentation/technical/products/pressure/documents/doc-rosemount-3051-00809-0100-4001.pdf)
- **ifm PN7094** — Sensor de pressão IO-Link. O IODD documenta os dados de processo que podem ser lidos através de um mestre compatível. [IODD](https://www.ifm.com/download/files/ifm-PN7094%20Status%20B-20190307-IODD11-en/%24file/ifm-PN7094%20Status%20B-20190307-IODD11-en.pdf)
- **Presys PCON-Y17** — Controlador e calibrador de pressão. O fabricante documenta Ethernet e comunicação serial SCPI via adaptador USB. [Ficha técnica em português](https://presys.com.br/pdf/pt/folder_pcon_y17.pdf#page=2)

## Temperatura

- **Fluke 1524** — Termômetro de referência com dois canais. RS-232, comandos textuais e formato de dados no guia técnico. [Guia técnico](https://assets.fluke.com/manuals/1523-24_tgeng0200.pdf#page=52)
- **Fluke 9144** — Calibrador de bloco seco. O guia da série cobre a interface e a programação remota. Priorizar consultas de temperatura na integração. [Guia da série](https://assets.fluke.com/manuals/9142_43_rgeng0000.pdf) · [Produto](https://www.fluke.com/en-us/product/calibration-tools/temperature-calibrators/fluke-calibration-9144)
- **Fluke 4181** — Calibrador infravermelho, com interface RS-232. Candidato para leitura de um padrão de temperatura por radiação. [Especificações e manuais](https://www.fluke.com/en-us/product/calibration-tools/temperature-calibrators/fluke-calibration-4180-4181)
- **NOVUS N1200** — Controlador de processos. Modbus RTU por USB CDC e por RS-485 na variante correspondente. Candidato para leitura da variável de processo. [Manual, comunicação serial](https://cdn.novusautomation.com/downloads/manual_n1200_v20x_n_en.pdf#page=25)
- **Full Gauge MT-512E Log** — Controlador de refrigeração com comunicação RS-485 para o software Sitrad. A leitura direta depende de confirmar a documentação do protocolo. [Manual em português](https://www.fullgauge.com.br/public/uploads/files/products/manual-de-produto-148-110.pdf#page=4)

## Grandezas elétricas e frequência

- **Keysight 34461A** — Multímetro de bancada. SCPI por USB ou LAN, documentado no guia de migração do 34401A. [Guia de comunicação](https://www.keysight.com/zz/en/assets/7018-05179/technical-overviews/5992-1455.pdf)
- **Keithley DMM6500** — Multímetro de bancada. USB e LAN, com SCPI e TSP. Selecionar a linguagem usada pela unidade de teste. [Manual de referência](https://download.tek.com/manual/DMM6500-901-01B_Sept_2019_Ref.pdf)
- **Fluke 5522A** — Calibrador de múltiplas grandezas, com controle remoto por RS-232 ou IEEE-488. Para os primeiros testes, limitar a comunicação a consultas. [Manual de operação](https://media.fluke.com/841a8540-b353-4771-97ac-b10800c1f117_original%20file.pdf)
- **Fluke 754** — Calibrador de processos com HART. A Fluke documenta a conexão USB como porta COM no Windows e o fluxo de transferência com DPCTrack2. O protocolo de leitura direta ainda precisa ser confirmado para o InstruPro. [Produto e manuais](https://www.fluke.com/en-us/product/calibration-tools/multifunction-calibrators/fluke-754) · [Driver oficial](https://www.fluke.com/en-ca/support/software-downloads/fluke-753-process-calibrator-firmware-update-software-download)
- **Keysight 53220A** — Contador universal de frequência e tempo. Controle por USB ou LAN com SCPI. [Suporte e manuais](https://www.keysight.com/gb/en/support/53220A/350-mhz-universal-frequency-counter-timer-12-digits-s-100-ps.html) · [Guia de programação](https://www.keysight.com/nl/en/assets/7018-02717/technical-overviews/5990-6570.pdf)

## Vazão

- **Endress+Hauser Proline Promag W 400** — Medidor eletromagnético na variante Modbus RS-485. Consultar a revisão do manual e o mapa de registros da configuração escolhida. [Produto e manuais](https://www.endress.com/en/field-instruments-overview/flow-measurement-product-overview/electromagnetic-flowmeter-promag-w400-5w4c)
- **Emerson Micro Motion 5700** — Transmissor Coriolis. A opção de I/O compatível disponibiliza Modbus RS-485; a porta de serviço USB documentada tem finalidade temporária. [Ficha técnica, comunicação digital](https://www.emerson.com/is/content/emerson/en/measurement-instrumentation/technical/products/flow-coriolis/documents/dl-mmi-ps-001885.pdf#page=21)

## Nível

- **VEGA VEGAPULS C 21** — Radar na variante Modbus. Manual com conexão RS-485, parâmetros de comunicação e registros. [Manual Modbus](https://www.vega.com/api/sitecore/DocumentDownload/Handler?documentContainerId=1006651&documentGroupId=58343&fileExtension=pdf&languageId=2&softwareVersion=&version=30-10-2026)
- **Siemens SITRANS LR150** — Transmissor radar na variante 4–20 mA/HART. Candidato para leitura com modem HART e confirmação da configuração da unidade. [Manual HART](https://cache.industry.siemens.com/dl/files/370/109781370/att_1028932/v1/A5E50352155-AAen_LR150_Hart_OI.pdf)

## Umidade e condições ambientais

- **Vaisala HMP155** — Sonda de umidade e temperatura na variante com saída digital RS-485. O guia inclui configuração serial e consultas. [Guia serial](https://docs.vaisala.com/r/M210912EN-J/en-US/GUID-317A6C82-9D7F-486A-93F2-6C34A59AB95F)
- **Fluke 1620A DewK** — Termo-higrômetro com RS-232 e Ethernet. O guia documenta o acesso remoto às leituras. [Guia, capítulo 8](https://content.fluke.com/comx/applications/1620a_ug.pdf#page=77)

## Massa e pesagem

- **Mettler Toledo IND570** — Terminal de pesagem com porta serial RS-232/422/485. A opção Modbus TCP depende da configuração. [Manual de instalação](https://www.mt.com/dam/product_organizations/industry/IndustrialTerminals/30205319_R06_MAN_IND570_IM_ML.pdf#page=10) · [Opções do produto](https://www.mt.com/us/en/home/products/Transport_and_Logistics_Solutions/truck-and-rail-scale-systems/truck-scale-systems/ind570-harsh-30116176001.html)
- **A&D Apollo GX-A** — Balança de precisão com RS-232C e USB. Conferir o modo USB e o protocolo da variante. [Manual de comunicação](https://www.aandd.jp/products/manual/balances/gx-a_gf-a_communicationmanual.pdf)
- **Toledo do Brasil 9091AC** — Indicador de pesagem e contagem. A documentação do PCLINK7 descreve leitura pela porta serial; é preciso confirmar o formato de acesso para a integração. [Documentação 9091AC](https://help.toledobrasil.com/PClink7/Considera__es_sobre_o_9091A.htm)

## Força, torque e dimensional

- **Mark-10 Série 5** — Dinamômetro digital, com USB e saída serial. Candidato para simular força e transmissão de medições. [Manual](https://mark-10.com/downloads/product-downloads/manualSeries5.pdf)
- **Norbar TTT Série 3** — Indicador de torque com saída RS-232-C. O modo de acompanhamento pode transmitir continuamente. [Ficha do produto](https://www.norbar.com/uk_en/ttt-series-3-torque-measurement-instrument-with-button-interface-pb_tmi43228_.html)
- **Mitutoyo ABSOLUTE Digimatic 500-171-30** — Paquímetro com saída Digimatic. O cabo USB Input Tool Direct permite receber a medida como entrada de teclado. [Paquímetro](https://dev.pim.mitutoyo.com/products/small-tool-instruments-and-data-management/calipers/digimatic-calipers/absolute-digimatic-caliper/) · [Cabos USB](https://www.mitutoyo.com/products/small-tool-instruments-and-data-management/data-management/wired-interfaces/usb-direct-cables/)

## Análise de líquidos e gases

- **Endress+Hauser Liquiline CM442** — Transmissor para pH, condutividade e outras grandezas conforme o sensor. Candidato na opção Modbus TCP. [Ficha e manuais](https://www.be.endress.com/en/field-instruments-overview/liquid-analysis-product-overview/digital-field-transmitter-cm442)
- **Vaisala GMP252** — Sonda de CO₂ com comunicação Modbus RTU. O fabricante publica os registros de medição e exemplos. [Guia e exemplos Modbus](https://docs.vaisala.com/r/M211897EN-F/en-US/GUID-8F93F5AB-3796-4872-9205-91D789C77EF2)

## Vibração e acústica

- **Fluke 805 FC** — Medidor de vibração. Candidato para importação de medições exportadas por USB e tratadas em planilha. [Manual, exportação](https://assets.fluke.com/manuals/805_____umeng0200.pdf#page=44)
- **Svantek SV 977D** — Medidor de som e vibração. Interface USB-C com comandos remotos e RS-232 conforme acessório. [Manual, apêndice A](https://svantek.com/wp-content/uploads/2022/06/SV-977D_Man_EN_v.1.00_2022-11-23.pdf#page=177)

## Prioridade de implementação

1. **WIKA CPG2500** para leitura serial textual, **Promag W 400 Modbus RS-485** para leitura por registros e **Keysight 34461A** para consultas SCPI por LAN. São as três referências iniciais para simular respostas e validar o fluxo de captura.
2. Reaproveitar os transportes e os decodificadores por protocolo. Cada perfil registra comandos de consulta, campos de resposta, grandeza, unidade, escala e variantes confirmadas. Interfaces opcionais, como HART, BLE, IO-Link, entrada de teclado ou importação de arquivos, ficam em trilhas próprias.
3. Manter o status de teste separado por modelo, variante, firmware, interface, driver e sistema. Declarar **validado em bancada** após comparar a indicação recebida com o mostrador da unidade física.

## Ficha inicial de comunicação do CPG2500

- **Referência documental** — WIKA/Mensor CPG2500, manual PN 0018908001Z, edição 02/2025, capítulo 7. A versão de firmware da unidade e a identificação do transdutor serão coletadas na bancada. [Manual oficial](https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg2500_en_um.pdf#page=52)
- **Interface e driver** — A bancada do InstruPro usa Web Serial em navegador compatível, com seleção explícita da porta. Para RS-232, confira o pinout do cabo DB9 no manual. Se for usado um conversor USB–RS-232, registre seu modelo e o driver que o Windows de bancada utilizar. [Procedimento Web Serial](https://developer.chrome.com/docs/capabilities/serial/)
- **Configuração alvo** — Conjunto Mensor, saída 2, eco desligado e 57.600 baud, 8 bits, sem paridade, 1 bit de parada. O adaptador consulta a indicação do canal ativo com o comando de leitura e interpreta a pressão e a unidade devolvidas. A faixa e o tipo de pressão dependem do transdutor e devem ser conferidos no visor. [Parâmetros e formato](https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg2500_en_um.pdf#page=53)
- **Ensaio de bancada pendente** — Compare o valor e a unidade com o visor, confirme os parâmetros reais e simule desconexão e ausência de resposta. Registre porta, versão do sistema, navegador, firmware, transdutor e driver. As leituras físicas ficam na tela de diagnóstico nesta entrega.

### Roteiro de aceite físico do CPG2500

1. Registre firmware, transdutor, tipo e faixa de pressão, cabo ou conversor, driver, porta, Windows e navegador. Confira modo Mensor, saída 2 e os parâmetros seriais descritos na ficha.
2. Em **Dispositivos → Catálogo de equipamentos → Bancada CPG2500**, selecione a porta da unidade. Em cada ponto estável da faixa escolhido pelo técnico, anote a indicação e a unidade exibidas no visor, a leitura original recebida e a conversão para bar. Compare os resultados usando o critério definido pela metrologia.
3. Interrompa a conexão, verifique a mensagem apresentada e reconecte. Confirme que a primeira indicação recuperada corresponde ao visor. Se a comunicação não voltar, use **Continuar com entrada manual** e registre o ocorrido.
4. Registre data, responsável e evidências. O status físico pode avançar após a comparação e o aceite do técnico.

Na simulação, a resposta passa pelo mesmo transporte serial e decodificador da bancada. Os cenários disponíveis cobrem leitura fragmentada, zero, valor negativo, resposta lenta, resposta inválida, ausência de resposta e perda de conexão. A tela informa o tempo de resposta. Os valores usados nesses testes são sintéticos.

## Ficha inicial de comunicação do Promag W 400

- **Variante** — Proline Promag W 400 Modbus RS-485. Na simulação, endereço 1, função 03 e ordem de bytes de fábrica 1–0–3–2. [Manual de operação BA01231D](https://bdih-download.endress.com/file/2af1deb8b36ce504f373acec9860e5be/BA01231DEN_0621-00.pdf#page=89)
- **Vazão volumétrica** — Registros 3874–3875, offset 3873 na consulta, valor de 32 bits com ponto flutuante. Unidade no registro 2103, offset 2102. O painel aceita m³/h, L/s e L/min e converte para m³/h. [Mapa de registros GP01045D](https://bdih-download.endress.com/file/d23e2286b7982532075e2633d6597bbf/GP01045DEN_0221-00.pdf#page=185)
- **Aceite físico pendente** — Identifique a variante e o firmware e confira endereço, velocidade, paridade, bits de parada, cabeamento e ordem dos bytes. Registre o conversor e o driver, se usados. Depois de integrar um transporte RS-485 físico, compare o valor e a unidade capturados com o visor em pontos estáveis escolhidos pelo técnico e registre o aceite.

## Ficha inicial de comunicação do Keysight 34461A

- **Interface** — Keysight Truevolt 34461A com SCPI por LAN. O fabricante documenta o protocolo TCP/IP Socket na porta 5025. A bancada atual usa transporte em memória. [Guia Truevolt, conexão LAN](https://www.keysight.com/pk/en/assets/9018-03876/service-manuals/9018-03876.pdf#page=152)
- **Leitura simulada** — A consulta READ? pressupõe o instrumento configurado para tensão contínua, uma amostra e disparo imediato. A resposta é um valor em volts seguido de quebra de linha. O painel converte para mV e sinaliza sobrecarga, formato inválido e timeout. A consulta inicia uma medição e substitui as leituras que estavam na memória do instrumento. [Terminadores SCPI](https://www.keysight.com/pk/en/assets/9018-03876/service-manuals/9018-03876.pdf#page=193) · [Consulta READ?](https://www.keysight.com/pk/en/assets/9018-03876/service-manuals/9018-03876.pdf#page=202)
- **Aceite físico pendente** — Registre firmware, interface e configuração de medição. Depois de integrar um transporte LAN local, confirme a identificação do instrumento, compare valor e unidade com o visor em pontos estáveis escolhidos pelo técnico e confira recuperação após desconexão.
