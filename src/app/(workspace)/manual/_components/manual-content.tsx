import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const sections = [
  {
    title: "1. Acesso e requisitos",
    paragraphs: [
      "Utilize uma versão atual do Chrome, Edge, Firefox ou Safari e mantenha conexão com a internet. A aplicação guarda os registros no Supabase, vinculados à sua conta.",
      "O acesso é feito com e-mail e senha. Cada conta acessa somente os próprios registros, protegidos por Row Level Security.",
    ],
  },
  {
    title: "2. Cadastro de instrumentos",
    ordered: [
      "Acesse Instrumentos e preencha o formulário Novo instrumento.",
      "Informe TAG, descrição, área industrial, fabricante, modelo, série e localização.",
      "Selecione a grandeza, incluindo tensão, corrente ou resistência para ensaios elétricos. Defina a faixa mínima, a faixa máxima, a unidade e o sinal de saída.",
      "Informe a tolerância em percentual da amplitude da faixa e a periodicidade em meses.",
      "Salve. A TAG é exclusiva dentro da sua conta.",
    ],
  },
  {
    title: "3. Registro de calibração",
    paragraphs: [
      "Selecione a TAG e preencha data de execução, empresa, cliente, executante, padrão, certificado do padrão, rastreabilidade e procedimento. Registre temperatura e umidade quando aplicáveis.",
      "A etapa As Found documenta os resultados antes do ajuste. Preencha os cinco pontos de 0%, 25%, 50%, 75% e 100% nos ciclos Ascendente e Descendente. Pontos adicionais podem ser incluídos em percentual da faixa.",
      "Após um ajuste, acrescente a etapa As Left e registre novamente ambos os ciclos. Todas as medições exigem indicação e incerteza expandida.",
    ],
  },
  {
    title: "4. Cálculos e regra de decisão",
    paragraphs: [
      "Span = faixa máxima − faixa mínima. Erro absoluto (com sinal) = indicação − referência. Erro percentual = erro / span × 100.",
      "A regra conservadora aprova um ponto quando |erro| + U ≤ tolerância, com U e tolerância convertidos para a mesma base. Todos os pontos da etapa final devem ser aprovados. Se houver As Left, ela determina a decisão final sem excluir os resultados As Found.",
      "A incerteza expandida deve ser determinada e informada por profissional qualificado; o sistema não calcula orçamento de incerteza.",
    ],
  },
  {
    title: "5. Vencimentos e monitoramento",
    paragraphs: [
      "Verde: mais de 30 dias até o vencimento. Amarelo: vencimento entre hoje e os próximos 30 dias. Vermelho: vencido ou reprovado. Cinza: sem registro de calibração.",
      "Uma calibração aprovada atualiza a última execução e calcula a próxima data por meses de calendário. Uma reprovação não renova a validade.",
    ],
  },
  {
    title: "6. Certificados e relatórios",
    paragraphs: [
      "Os certificados preservam uma cópia dos dados técnicos usados na execução. Abra o certificado e use Exportar PDF para imprimir ou salvar o documento.",
      "Relatórios podem ser preparados em Excel (.xlsx) ou PDF (.pdf), com identificação, indicadores e tabelas detalhadas. Prepare o arquivo e use o link de download.",
      "Não há assinatura digital nem declaração de acreditação automática. Providencie as assinaturas antes de emitir o documento ao cliente.",
    ],
  },
  {
    title: "7. Segurança e limitações",
    paragraphs: [
      "Utilize senha exclusiva. Cada conta acessa apenas seus próprios registros. Exporte cópias dos relatórios periodicamente.",
      "Os registros de calibração são imutáveis na aplicação; uma correção deve ser documentada como nova execução com observação explicativa. Não exclua instrumentos que possuam histórico.",
      "Esta versão não é um sistema acreditado, não substitui revisão metrológica e não tem operação offline. A utilização comercial exige validação técnica dos procedimentos.",
    ],
  },
] as const;

export function ManualContent() {
  return (
    <article className="grid gap-4">
      {sections.map((section) => (
        <Card key={section.title}>
          <CardHeader>
            <CardTitle>
              <h2>{section.title}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {"paragraphs" in section &&
              section.paragraphs.map((paragraph) => (
                <p
                  key={paragraph}
                  className="text-sm leading-6 text-muted-foreground"
                >
                  {paragraph}
                </p>
              ))}
            {"ordered" in section && (
              <ol className="list-decimal space-y-1 pl-5 text-sm leading-6 text-muted-foreground">
                {section.ordered.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      ))}
    </article>
  );
}
