import { ApplicationService } from '../../common/application/application.service';
import { IWaitingListRepository } from '../domain/repositories/waiting-list-repository.interface';
import { CustomerId } from '../domain/entities/customer.entity';
import { EventSectionId } from '../domain/entities/event-section';
import { EventId } from '../domain/entities/event.entity';
import { WaitingList } from '../domain/entities/waiting-list';
import {
  WaitingListEntry,
  WaitingListEntryStatus,
} from '../domain/entities/waiting-list-entry';

export class WaitingListService {
  constructor(
    private applicationService: ApplicationService,
    private waitingListRepository: IWaitingListRepository,
  ) {}

  async list(input: { event_id: string; section_id: string }) {
    return this.applicationService.run(async () => {
      //....
    });
  }

  async join(input: {
    event_id: string;
    section_id: string;
    customer_id: string;
  }) {
    return this.applicationService.run(async () => {
      const eventId = new EventId(input.event_id);
      const sectionId = new EventSectionId(input.section_id);

      let waitingList = await this.waitingListRepository.findByEventAndSection(
        eventId,
        sectionId,
      );

      if (!waitingList) {
        waitingList = WaitingList.create({
          event_id: eventId,
          section_id: sectionId,
        });
      }

      const entry = waitingList.addCustomer({
        customer_id: new CustomerId(input.customer_id),
        event_id: new EventId(input.event_id),
        section_id: new EventSectionId(input.section_id),
      });

      await this.waitingListRepository.add(waitingList);
      return entry;
    });
  }
}
