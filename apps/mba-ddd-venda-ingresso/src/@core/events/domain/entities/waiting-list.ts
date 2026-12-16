import { AggregateRoot } from '../../../common/domain/aggregate-root';
import Uuid from '../../../common/domain/value-objects/uuid.vo';
import {
  AnyCollection,
  ICollection,
  MyCollectionFactory,
} from '../../../common/domain/my-collection';
import { EventId } from './event.entity';
import { CustomerId } from './customer.entity';
import { EventSectionId } from './event-section';
import { WaitingListEntry } from './waiting-list-entry';
import { CustomerJoinedWaitingList } from '../events/domain-events/customer-joined-waiting-list';
import { WaitingListEntryStatus } from './waiting-list-entry';
import { EventSpotId } from './event-spot';
import { SpotOfferedToWaitingCustomer } from '../events/domain-events/spot-offered-to-waiting-customer.event';

export class WaitingListId extends Uuid {}

export type CreateWaitingListCommand = {
  event_id: EventId;
  section_id: EventSectionId;
};

export type AddCustomerToListCommand = {
  customer_id: CustomerId;
};

export type WaitingListConstructorProps = {
  id?: WaitingListId | string;
  event_id: EventId | string;
  section_id: EventSectionId | string;
};

export type NotifyNextCustomerCommand = {
  spot_id: EventSpotId;
};

export class WaitingList extends AggregateRoot {
  id: WaitingListId;
  event_id: EventId;
  section_id: EventSectionId;
  private _entries: ICollection<WaitingListEntry>;

  constructor(props: WaitingListConstructorProps) {
    super();
    this.id =
      typeof props.id === 'string'
        ? new WaitingListId(props.id)
        : props.id ?? new WaitingListId();
    this.event_id =
      props.event_id instanceof EventId
        ? props.event_id
        : new EventId(props.event_id);
    this.section_id =
      props.section_id instanceof EventSectionId
        ? props.section_id
        : new EventSectionId(props.section_id);
    this._entries = MyCollectionFactory.create<WaitingListEntry>(this);
  }

  static create(command: CreateWaitingListCommand) {
    const waitingList = new WaitingList(command);
    return waitingList;
  }

  addCustomer(command: AddCustomerToListCommand) {
    const alreadyPending = this.entries.find(
      (entry) =>
        entry.customer_id.equals(command.customer_id) &&
        entry.status === WaitingListEntryStatus.PENDING,
    );

    if (alreadyPending) {
      throw new Error('Customer already in waiting list');
    }

    const entry = WaitingListEntry.create({
      customer_id: command.customer_id,
      position: this.entries.size + 1,
    });

    this.entries.add(entry);
    this.addEvent(
      new CustomerJoinedWaitingList(
        this.id,
        this.event_id,
        this.section_id,
        entry.customer_id,
      ),
    );

    return entry;
  }

  notifyNextCustomer(command: NotifyNextCustomerCommand) {
    const nextEntryList = this.entries
      .values()
      .filter((entry) => entry.status === WaitingListEntryStatus.PENDING)
      .sort((a, b) => a.position - b.position)[0];

    const nextEntry = nextEntryList[0];

    if (!nextEntry) {
      return;
    }

    nextEntry.markAsNotified();
    this.addEvent(
      new SpotOfferedToWaitingCustomer(
        this.id,
        nextEntry.customer_id,
        this.event_id,
        this.section_id,
        command.spot_id,
      ),
    );
  }

  get entries(): ICollection<WaitingListEntry> {
    return this._entries as ICollection<WaitingListEntry>;
  }

  set entries(entries: AnyCollection<WaitingListEntry>) {
    this._entries = MyCollectionFactory.createFrom<WaitingListEntry>(entries);
  }

  toJSON() {
    return {
      id: this.id.value,
      event_id: this.event_id.value,
      section_id: this.section_id.value,
      entries: [...this._entries].map((entry) => entry.toJSON()),
    };
  }
}
