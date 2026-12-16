import { IDomainEventHandler } from '../../../common/application/domain-event-handler.interface';
import { DomainEventManager } from '../../../common/domain/domain-event-manager';
import { EventSpotReleased } from '../../domain/events/domain-events/event-spot-released.event';
import { IWaitingListRepository } from '../../domain/repositories/waiting-list-repository.interface';

export class NotifyWaitingCustomerHandler implements IDomainEventHandler {
  constructor(
    private waitingListRepository: IWaitingListRepository,
    private domainEventManager: DomainEventManager,
  ) {}

  async handle(event: EventSpotReleased): Promise<void> {
    const waitingList = await this.waitingListRepository.findByEventAndSection(
      event.aggregate_id,
      event.section_id,
    );

    if (!waitingList) {
      return;
    }

    waitingList.notifyNextCustomer({ spot_id: event.spot_id });
    await this.waitingListRepository.add(waitingList);
    await this.domainEventManager.publish(waitingList);
    await this.domainEventManager.publishForIntegrationEvent(waitingList);
  }

  static listensTo(): string[] {
    return [EventSpotReleased.name];
  }
}
