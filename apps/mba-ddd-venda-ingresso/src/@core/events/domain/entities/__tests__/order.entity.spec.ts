import { OrderCancelled } from '../../events/domain-events/order-cancelled.event';
import { CustomerId } from '../customer.entity';
import { EventSpotId } from '../event-spot';
import { Order, OrderStatus } from '../order.entity';

describe('Order Entity Unit Tests', () => {
  function createOrder() {
    return Order.create({
      customer_id: new CustomerId(),
      event_spot_id: new EventSpotId(),
      amount: 100,
    });
  }

  function cancelledEvents(order: Order) {
    return [...order.events].filter(
      (event) => event instanceof OrderCancelled,
    ) as OrderCancelled[];
  }

  test('deve cancelar um pedido pendente e registrar o OrderCancelled', () => {
    const order = createOrder();

    order.cancel();

    expect(order.status).toBe(OrderStatus.CANCELLED);
    const cancelled = cancelledEvents(order);
    expect(cancelled).toHaveLength(1);
    expect(cancelled[0].aggregate_id.equals(order.id)).toBe(true);
    expect(cancelled[0].status).toBe(OrderStatus.CANCELLED);
    expect(cancelled[0].event_spot_id.equals(order.event_spot_id)).toBe(true);
  });

  test('deve cancelar um pedido pago', () => {
    const order = createOrder();
    order.pay();

    order.cancel();

    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(cancelledEvents(order)).toHaveLength(1);
  });

  test('não deve cancelar um pedido já cancelado', () => {
    const order = createOrder();
    order.cancel();

    expect(() => order.cancel()).toThrow('Order already cancelled');
    expect(cancelledEvents(order)).toHaveLength(1);
  });
});
