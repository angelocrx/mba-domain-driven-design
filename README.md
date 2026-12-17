# MBA Full Cycle - Domain Driven Design

Este repositório contém o código-fonte e material didático do curso de Domain Driven Design do MBA Full Cycle.

O projeto é feito com Nestjs, mas o conteúdo é independente de linguagem ou framework.

## Pré-requisitos

- Node.js 18+
- Docker

## Executar o projeto

Suba as aplicações MySQL, RabbitMQ e Redis:

```bash
docker-compose up -d
```

Instale as dependências do Node.js:

```bash
npm install
```

Crie as tabelas no banco `events`. O comando apaga os dados que já existirem nele:

```bash
npx mikro-orm schema:fresh --run
```

Suba a API principal, que responde em `http://localhost:3000`:

```bash
npm run start:dev
```

Em outro terminal, suba o app de e-mails, que consome os eventos de integração e responde em `http://localhost:3001`:

```bash
npx nest start emails
```

Use o arquivo `api.http` como referência para fazer as requisições HTTP. Este arquivo funciona com a extensão [REST Client](https://marketplace.visualstudio.com/items?itemName=humao.rest-client) do VSCode. Os IDs das variáveis (`@partner_id`, `@customer_id`, `@event_id` e as demais) são exemplos: troque cada um pelo ID devolvido na criação do registro.

## Executar os testes

Com o MySQL no ar:

```bash
npm test
```

Os testes de repositório e de aplicação usam o mesmo banco `events` e recriam as tabelas. Depois de rodar a suíte, execute `npx mikro-orm schema:fresh --run` de novo antes de usar a API.

## Lista de espera de ingressos

Quando uma seção esgota, o cliente pode entrar na lista de espera dela. Se um pedido da seção é cancelado, o lugar volta a ficar disponível e o primeiro cliente pendente da lista é avisado. O aviso não reserva o lugar: quem comprar primeiro leva.

| Ação | Requisição |
|---|---|
| Cancelar um pedido | `POST /events/{event_id}/orders/{order_id}/cancel` |
| Entrar na lista de espera | `POST /events/{event_id}/sections/{section_id}/waiting-list` |
| Consultar a lista de espera | `GET /events/{event_id}/sections/{section_id}/waiting-list` |

Na resposta, o `status` do pedido é `0` (pendente), `1` (pago) ou `2` (cancelado), e o `status` da entrada na lista é `0` (pendente) ou `1` (notificado).

### Por que a `WaitingList` fica fora do `Event`

A `WaitingList` é um agregado próprio porque as regras dela dependem só das suas entradas: um cliente não pode estar pendente duas vezes, e o próximo avisado é sempre o primeiro pendente. Nenhuma regra do `Event` precisa conhecer a lista. Além disso, o `Event` já é um agregado grande, que carrega todas as seções e todos os lugares. Com a lista dentro dele, o agregado cresceria a cada cliente que entra, e uma simples troca de nome do evento carregaria também as listas de todas as seções. Por isso a `WaitingList` guarda apenas o `event_id` e o `section_id`, e reage ao `EventSpotReleased` quando um lugar é liberado. A checagem de seção esgotada, que precisa dos dois lados, fica no `WaitingListService`, que consulta o `Event` antes de adicionar o cliente. A regra de alterar um único agregado por transação é quebrada no cancelamento: os handlers rodam no mesmo processo, antes do commit, e por isso pedido, evento, reserva e lista são gravados juntos. Isso vem do mecanismo de eventos do projeto e é aceitável aqui. Como os agregados só se conhecem por ID e por eventos, essa reação poderia passar para outra transação sem mudar o domínio.

### O que acontece quando um pedido é cancelado

O comando é o `OrderService.cancel`, que roda dentro do `ApplicationService.run`, chama o `Order.cancel()` e registra o evento `OrderCancelled`. Ele não mexe no evento nem na lista de espera; o resto acontece por reação. O `OrderGeneralHandler` escuta o `OrderCancelled`, encontra o `Event` dono do lugar, libera o lugar, apaga a `SpotReservation` e publica o `EventSpotReleased`. O `NotifyWaitingCustomerHandler` escuta o `EventSpotReleased`, busca a `WaitingList` da seção e marca a primeira entrada pendente como notificada, o que registra o `SpotOfferedToWaitingCustomer`. Se não houver lista ou ninguém pendente, o fluxo termina ali, sem erro. O `SpotOfferedToWaitingCustomer` vira o evento de integração `SpotOfferedToWaitingCustomerIntegrationEvent`, que entra na fila `integration-events` do Bull e é enviado ao RabbitMQ pelo `IntegrationEventsPublisher`. Quem consome é o `ConsumerService`, do app `emails`, que mostra no log o cliente e a seção avisados.

### Limitação conhecida

O `ApplicationService` só publica os eventos de integração, depois do commit, dos agregados alterados pelo próprio comando. A `WaitingList` é alterada por um handler, então o `NotifyWaitingCustomerHandler` precisa publicar o evento de integração por conta própria, e isso acontece antes do commit no banco. Se o commit falhar, o aviso já terá saído para o app de e-mails, mas o cancelamento não terá sido gravado. O mecanismo de eventos do projeto foi mantido como está.

### Documentação

- [Event storming](docs/event-storming.excalidraw), que abre no [Excalidraw](https://excalidraw.com)
- [Linguagem ubíqua](docs/linguagem-ubiqua.md)

## Professor

<a href="https://github.com/argentinaluiz">
    <img src="https://avatars.githubusercontent.com/u/4926329?v=4?s=100" width="100px;" alt=""/>
    <br />
    <sub>
        <b>Luiz Carlos</b>
    </sub>
</a>
