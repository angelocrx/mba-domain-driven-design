# Linguagem ubíqua: lista de espera

| Termo | No código | Definição |
|---|---|---|
| Evento | `Event` | O show, peça ou palestra que vende ingressos. É dividido em seções, e cada seção tem seus lugares. |
| Lugar | `EventSpot` | O assento vendido ao cliente. Pode estar disponível ou reservado. |
| Pedido | `Order` | A compra de um lugar feita por um cliente. |
| Cancelamento | `OrderCancelled` | Desistência de um pedido. Um pedido só pode ser cancelado uma vez, e o lugar dele volta a ficar disponível. |
| Reserva de lugar | `SpotReservation` | Trava que impede que o mesmo lugar seja vendido para duas pessoas. É apagada quando o pedido é cancelado. |
| Liberação de lugar | `EventSpotReleased` | Momento em que um lugar reservado volta a ficar disponível por causa de um cancelamento. |
| Seção esgotada | `Section is not sold out` | Seção sem nenhum lugar disponível para reserva. Só dá para entrar na lista de espera de uma seção esgotada; se ainda houver lugar, o sistema responde com esse erro. |
| Lista de espera (ou fila) | `WaitingList` | Clientes que aguardam vaga em uma seção esgotada, por ordem de chegada. Cada seção de um evento tem a sua. |
| Entrada | `WaitingListEntry` | O registro de um cliente na lista de espera, com a posição de chegada e a situação dele. |
| Pendente | `PENDING` | Situação da entrada que ainda aguarda vaga. Enquanto estiver pendente, o cliente não pode entrar de novo na mesma lista. |
| Notificado | `NOTIFIED` | Situação da entrada cujo cliente já foi avisado de uma vaga. A mesma entrada não é avisada outra vez. |
| Vaga oferecida | `SpotOfferedToWaitingCustomer` | Aviso de que abriu um lugar, dado ao primeiro cliente pendente da lista. O lugar não fica guardado: quem comprar primeiro leva. |
