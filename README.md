# Horlog

Aplicativo desktop (Electron + React + TypeScript + SQLite) para apontamento de horas por projeto e item de desenvolvimento.

## Funcionalidades

- **Múltiplos projetos**: cadastro, edição, exclusão, cliente/equipe e cor identificadora.
- **Itens de desenvolvimento por projeto**: controle de status (`A fazer`, `Em andamento`, `Concluído`), horas estimadas e barra de progresso (realizado vs. estimado).
- **Cronômetro (Play / Pause / Salvar)** + **Apontamento manual de horas**: barra persistente no topo do app e histórico completo com filtros.
- **Dashboard**: resumo de horas (hoje, 7 dias, 30 dias, geral), gráfico diário dos últimos 14 dias e detalhamento por projeto e item.
- **Relatórios**: exportação em **CSV** e **JSON** filtrados por projeto e período.
- **Banco de dados local SQLite** com backend Node/API embutido.

## Como executar

```bash
# Instalar dependências
npm install

# Rodar o aplicativo desktop (API + Vite + Electron)
npm run dev

# Build de produção e iniciar o app desktop
npm start

# Rodar os testes automatizados da API + SQLite
npm test
```
