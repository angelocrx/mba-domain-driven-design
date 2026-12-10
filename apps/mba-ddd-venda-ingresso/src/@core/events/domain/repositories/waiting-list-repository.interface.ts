import { IRepository } from '../../../common/domain/repository-interface';
import { EventId } from '../entities/event.entity';
import { EventSectionId } from '../entities/event-section';
import { WaitingList } from '../entities/waiting-list';

export interface IWaitingListRepository extends IRepository<WaitingList> {
  findByEventAndSection(
    event_id: string | EventId,
    section_id: string | EventSectionId,
  ): Promise<WaitingList | null>;
}
