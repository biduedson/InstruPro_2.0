# Device Bridge — agente local Windows

O agente executa sob demanda no Windows PowerShell 5.1. A primeira versão, **0.1.0**, consulta pressão no CPG2500 pela porta COM e pode gerar um CSV de uma leitura. Use a importação em **Calibrações → Prévia de medições em CSV ou Excel**, no rascunho salvo do inventário pessoal. A prévia confere fase, sentido, ponto, unidade e indicações existentes antes da confirmação.

## Instalar e verificar

1. Obtenha o `manage-agent.ps1` do repositório confiável e a pasta da release com `agent.ps1`, `release.json`, `release.sig` e `publisher.json`. Solicite ao responsável a impressão SHA-256 da chave pública por um canal autenticado separado do pacote.
2. No PowerShell, no diretório do gerenciador, execute:

   ```powershell
   .\manage-agent.ps1 -Action Install -PackagePath 'C:\pacotes\device-agent-0.1.0' -PublisherSha256 '<SHA-256 da chave pública>'
   .\manage-agent.ps1 -Action Status
   .\manage-agent.ps1 -Action Run -AgentOptions @{ SelfTest = $true }
   .\manage-agent.ps1 -Action Run -AgentOptions @{ ListPorts = $true }
   ```

3. Confira a versão, o commit e o diagnóstico identificado como `simulator`. O diagnóstico simulado só mostra JSON. A instalação é por usuário, em `%LOCALAPPDATA%\CalibSys\DeviceBridge`, sem serviço em segundo plano.

## Capturar em bancada

Configure o CPG2500 em Mensor, formato de saída 2, 57600 baud, 8 bits, sem paridade e 1 stop bit. Selecione a COM que aparece ao conectar o equipamento com o driver do fabricante, quando necessário. Feche outras aplicações que estejam usando essa porta. [Ficha do equipamento](../CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md) · [Manual oficial](https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg2500_en_um.pdf#page=52)

```powershell
.\manage-agent.ps1 -Action Run -AgentOptions @{
    PortName = 'COM3'
    OutputCsv = 'C:\leituras\cpg2500-ponto1.csv'
    Phase = 'As Found'
    Cycle = 'Ascendente'
    Reference = 0
}
```

Informe `Point` e `Repetition` para um procedimento com pontos indexados. Use um nome de CSV novo a cada leitura. Sem `OutputCsv`, o agente só imprime a leitura e a unidade original em JSON. A porta é liberada após cada execução. Em caso de timeout, confirme a porta, a configuração e a indicação estável no visor antes de tentar novamente.

## Atualizar, recuperar e remover

- **Atualizar** — rode `Install` apontando para a pasta da versão nova. O gerenciador confere a assinatura RSA-SHA256 do manifesto com a chave fixada, verifica o hash do script e ativa a versão somente após a instalação. Valide com `Status` e `SelfTest`.
- **Recuperar** — use `-Action Rollback` para reativar a última versão anterior, cuja assinatura e arquivos são verificados novamente. Se a instalação inicial estiver corrompida, remova o agente, confirme a impressão digital com o responsável e reinstale a versão confiável.
- **Remover** — use `-Action Uninstall`. O gerenciador remove os arquivos que administra. Os CSVs exportados para a pasta de trabalho permanecem nela.
- **Suporte** — registre versão e commit de `Status`, mensagem de erro, COM, versão do Windows, driver e firmware, quando disponíveis. A validação com o equipamento físico segue pendente.

## Preparar uma release

Execute no repositório, com Node e Git, a partir de um commit revisado. O empacotador lê o script diretamente do objeto Git indicado, e a versão do argumento deve coincidir com a do script.

```powershell
node device-agent/package-release.mjs 0.1.0 (git rev-parse HEAD) '<caminho da chave RSA privada PEM>' '<nova pasta de saída>'
node --test scripts/device-agent-release.test.mjs
```

A chave de assinatura deve ter pelo menos 3072 bits e ficar sob controle do responsável pela distribuição. Entregue a pasta da release pelo canal autorizado e confirme a impressão SHA-256 separadamente. O manifesto assinado comprova a origem do pacote para o gerenciador. Quando a máquina exigir scripts Authenticode, a distribuição também precisa cumprir a política do Windows. Mantenha a política existente. [Política de assinatura no PowerShell](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_signing)

A assinatura foi validada com chave efêmera de teste no Windows. A publicação de um pacote oficial depende da chave de distribuição da organização. O teste automatizado usa porta serial emulada e exercita atualização, pacote adulterado, retorno de versão e desinstalação.
