# Preparação da integração BLE no InstruPro

## Candidatos e documentação

- **WIKA CPG1500** — O equipamento documenta os modos Bluetooth Classic e Classic + LE. O manual consultado descreve o uso com WIKA-Cal, e o mapa GATT necessário à leitura direta segue pendente. [Manual CPG1500, comunicação](https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg1500_en_de.pdf#page=20)
- **WIKA PEW-1000** — Candidato industrial escolhido para o piloto de leitura de pressão porque a WIKA publica os identificadores e o formato dos dados. A edição de julho de 2025 descreve BLE 4.2 ou posterior e pareamento seguro com o código individual da unidade. [Produto](https://www.wika.com/pt-br/pew_1000.WIKA) · [Protocolo BLE, §§ 1–2](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=5)

## Perfil de leitura do PEW-1000

- **Serviço de estado do produto** — `b75c0000-3bbc-4fb7-a7ea-37ba44f4c0b0`, publicado na edição de setembro de 2022. Confira a presença desse serviço na unidade piloto e anote o firmware. [Manual de 2022, § 3.3.2](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_1000_pew_1200_en.pdf#page=17)
- **Valor da pressão** — `b75c3000-3bbc-4fb7-a7ea-37ba44f4c0b0`, número de ponto flutuante de 4 bytes, disponível por leitura e notificação. **Unidade** — `b75c3007-3bbc-4fb7-a7ea-37ba44f4c0b0`, um byte de leitura com códigos `7` para bar, `237` para MPa e `6` para psi. O manual vincula a atualização do valor ao período de medição configurado. [Valor e unidade](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=16) · [Códigos de unidade, apêndice A](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=25)
- **Faixa** — As características `b75c3005-3bbc-4fb7-a7ea-37ba44f4c0b0` e `b75c3006-3bbc-4fb7-a7ea-37ba44f4c0b0` fornecem os limites na unidade do sensor. Capture a indicação, a unidade e os limites da mesma sessão para comparar com o cadastro. [Mapa de pressão, § 4.3.4](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=17)

### Ordem dos bytes a verificar

A edição de 2025 apresenta big-endian como convenção geral. O exemplo de pressão GATT da edição de 2022 mostra `A0 3C 2C 3D`, que produz cerca de `0,04205` em little-endian, próximo do valor de `0,0422` indicado na tabela. Com big-endian, a mesma sequência resulta em cerca de `−1,59 × 10⁻¹⁹`. A edição de 2025 declara little-endian especificamente para os anúncios BLE. Antes de habilitar a leitura física por GATT, confirme a ordem de **Pressure Value** com a WIKA ou comparando os bytes com uma pressão conhecida da variante e do firmware em teste. [Convenções de 2025](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=5) · [Exemplo GATT de 2022, § 3.3.2.1.6](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_1000_pew_1200_en.pdf#page=19) · [Anúncios BLE](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=8)

## Caminho para Windows

1. Avaliar **Web Bluetooth no Chrome** primeiro. Use uma origem segura e inicie a seleção por um clique do operador. Identifique a unidade pelo nome confirmado, pois ele é configurável. Na seleção, conceda acesso ao serviço de estado como serviço opcional, já que os anúncios descritos trazem nome e dados do fabricante. Teste o pareamento com o código da própria unidade. [Web Bluetooth no Chrome](https://developer.chrome.com/docs/capabilities/bluetooth) · [Anúncios PEW-1000](https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=7)
2. Se o navegador não atender ao pareamento, às permissões ou à reconexão no ambiente do piloto, testar um agente local Windows com as APIs GATT. As duas opções usam leitura ou assinatura da característica de pressão. Alterações de unidade, alarmes, offset e configuração do sensor ficam fora deste piloto. [Cliente GATT no Windows](https://learn.microsoft.com/windows/apps/develop/devices-sensors/gatt-client)
3. **Ambiente observado** — Windows 11 24H2, build 26100. O PnPUtil não listou dispositivos Bluetooth conectados nesta sessão. A escolha do transporte continua provisória até o teste com rádio e sensor.

## Casos da bancada simulada

Abra **Dispositivos → Catálogo de equipamentos → Bancada PEW-1000** a partir da busca pelo modelo. Selecione a ordem dos bytes, clique em **Simular conexão** e use **Ler pressão**. Desconecte antes de trocar a ordem dos bytes. A bancada usa respostas sintéticas e o mesmo contrato de leitura do Device Bridge.

- **Leitura e unidade** — `3F A0 00 00` em big-endian e `00 00 A0 3F` em little-endian representam a mesma amostra sintética de `1,25 bar` para o código `7`. Identifique a ordem de bytes de cada caso ao executar o ensaio.
- **Validação** — Exercite valor zero e negativo, comprimento diferente de quatro bytes, NaN e unidade desconhecida. Preserve o dado original para diagnóstico quando cabível e bloqueie o uso de leitura inválida na revisão.
- **Conexão** — Simule seleção cancelada, serviço ou característica ausente, falha de pareamento, ausência de atualização, desconexão e reconexão. Compare o relógio do sistema com o período de medição documentado. Uma leitura repetida, isoladamente, pode ser pressão estável.
- **Aceite físico** — Registre variante, firmware, Windows, navegador, rádio e driver. Compare as leituras e os limites com a unidade e uma referência conhecida em pontos escolhidos pela metrologia. Só depois marque a combinação como validada no catálogo.
