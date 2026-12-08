import { IDomainEventHandler } from '../../../common/application/domain-event-handler.interface';
import { DomainEventManager } from '../../../common/domain/domain-event-manager';
import { IOrderRepository } from '../../domain/repositories/order-repository.interface';
import { OrderCancelled } from '../../domain/events/domain-events/order-cancelled.event';
import { ISpotReservationRepository } from '../../domain/repositories/spot-reservation-repository.interface';
import { IEventRepository } from '../../domain/repositories/event-repository.interface';

export class OrderHandler implements IDomainEventHandler {
  constructor(
    private orderRepo: IOrderRepository,
    private eventRepo: IEventRepository,
    private spotReservationRepo: ISpotReservationRepository,
    private domainEventManager: DomainEventManager,
  ) {}

  async handle(event: OrderCancelled): Promise<void> {
    console.log(event);

    const orderId = event.aggregate_id;
    const spotReservationId = event.event_spot_id;

    const spotReservation =
      await this.spotReservationRepo.findById(spotReservationId);

    const order = this.orderRepo.findById(orderId);

    const x = this.eventRepo.findById();

    await this.spotReservationRepo.delete(spotReservation);

    this.eventRepo.add();
    //await this.domainEventManager.publish(agregado)
  }

  static listensTo(): string[] {
    return [OrderCancelled.name];
  }
}
