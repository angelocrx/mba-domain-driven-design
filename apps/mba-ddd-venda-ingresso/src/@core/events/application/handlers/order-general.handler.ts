import { IDomainEventHandler } from '../../../common/application/domain-event-handler.interface';
import { DomainEventManager } from '../../../common/domain/domain-event-manager';
import { OrderCancelled } from '../../domain/events/domain-events/order-cancelled.event';
import { IEventRepository } from '../../domain/repositories/event-repository.interface';
import { ISpotReservationRepository } from '../../domain/repositories/spot-reservation-repository.interface';

export class OrderGeneralHandler implements IDomainEventHandler {
  constructor(
    private eventRepo: IEventRepository,
    private spotReservationRepository: ISpotReservationRepository,
    private domainEventManager: DomainEventManager,
  ) {}

  async handle(event: OrderCancelled): Promise<void> {
    console.log(event);
    const eventSpotId = event.event_spot_id;
    const eventEntity = await this.eventRepo.findByEventSpotId(eventSpotId);
    eventEntity.markAsUnreserved({
      spot_id: eventSpotId,
    });
    const spotReservation = await this.spotReservationRepository.findById(
      eventSpotId,
    );
    this.spotReservationRepository.delete(spotReservation);
    this.eventRepo.add(eventEntity);
    await this.domainEventManager.publish(spotReservation);
    await this.domainEventManager.publish(eventEntity);
  }

  static listensTo(): string[] {
    return [OrderCancelled.name];
  }
}
