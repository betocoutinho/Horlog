# Horlog

Aplicativo desktop (Electron + React + TypeScript + SQLite) para apontamento de horas em projetos **SAP RICEFW**, com controle por fase e atividades fora de RICEFW.

## Funcionalidades

- **Múltiplos projetos SAP**: cadastro, edição, exclusão, cliente/equipe e cor identificadora.
- **Itens RICEFW (`R/I/C/E/F/W`)**: código opcional, status (`A fazer`, `Em andamento`, `Concluído`) e horas estimadas.
- **Fases por RICEFW**: criação automática das fases padrão SAP (**Critério de Entrada**, **Desenho Técnico**, **Desenvolvimento**, **Teste Unitário**) + suporte a fases customizadas, com horas contabilizadas individualmente por fase.
- **Outras atividades do projeto (fora de RICEFW)**: apontamento de **Reunião**, **Pausa**, **Inatividade** e **Outra atividade** diretamente no projeto.
- **Cronômetro (Play / Pause / Salvar)** + **Apontamento manual de horas**.
- **Dashboard SAP**: visão **Geral** ou **Por Projeto**, gráfico de 14 dias, horas por fase e distribuição por tipo de atividade.
- **Relatórios**: exportação em **CSV** e **JSON** filtrados por projeto, atividade, fase e período.
- **Banco de dados local SQLite** embutido (100% offline, sem envio de dados externos).

## Download

Os instaladores para Windows estão disponíveis na página de [Releases](https://github.com/betocoutinho/Horlog/releases).

## Desenvolvimento local

```bash
# Instalar dependências
npm install

# Rodar o aplicativo desktop em modo dev (API + Vite + Electron)
npm run dev

# Build de produção e iniciar o app desktop
npm start

# Gerar instalador Windows (.exe)
npm run dist:win

# Rodar testes automatizados da API + SQLite
npm test
```

## Assinatura de Código (Code Signing)

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

Consulte nossa [Política de Assinatura de Código e Privacidade](./CODE_SIGNING_POLICY.md).

## Licença

Distribuído sob a licença [MIT](./LICENSE).
