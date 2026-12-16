import { CustomerJoinedWaitingList } from '../../events/domain-events/customer-joined-waiting-list';
import { SpotOfferedToWaitingCustomer } from '../../events/domain-events/spot-offered-to-waiting-customer.event';
import { CustomerId } from '../customer.entity';
import { EventId } from '../event.entity';
import { EventSectionId } from '../event-section';
import { EventSpotId } from '../event-spot';
import { WaitingList } from '../waiting-list';
import { WaitingListEntryStatus } from '../waiting-list-entry';
import { initOrm } from './helpers';

describe('WaitingList Unit Tests', () => {
  initOrm();

  const { PENDING, NOTIFIED } = WaitingListEntryStatus;

  function createWaitingList() {
    return WaitingList.create({
      event_id: new EventId(),
      section_id: new EventSectionId(),
    });
  }

  function statuses(waitingList: WaitingList) {
    return waitingList.entries.map((entry) => entry.status);
  }

  function offeredEvents(waitingList: WaitingList) {
    return [...waitingList.events].filter(
      (event) => event instanceof SpotOfferedToWaitingCustomer,
    ) as SpotOfferedToWaitingCustomer[];
  }

  test('deve adicionar clientes pendentes na ordem de chegada', () => {
    const waitingList = createWaitingList();
    const customer1 = new CustomerId();
    const customer2 = new CustomerId();

    waitingList.addCustomer({ customer_id: customer1 });
    waitingList.addCustomer({ customer_id: customer2 });

    const [entry1, entry2] = waitingList.entries.values();
    expect(entry1.customer_id.equals(customer1)).toBe(true);
    expect(entry1.position).toBe(1);
    expect(entry2.customer_id.equals(customer2)).toBe(true);
    expect(entry2.position).toBe(2);
    expect(statuses(waitingList)).toEqual([PENDING, PENDING]);
  });

  test('deve registrar o CustomerJoinedWaitingList quando o cliente entra', () => {
    const waitingList = createWaitingList();
    const customer_id = new CustomerId();

    waitingList.addCustomer({ customer_id });

    const events = [...waitingList.events] as CustomerJoinedWaitingList[];
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(CustomerJoinedWaitingList);
    expect(events[0].aggregate_id.equals(waitingList.id)).toBe(true);
    expect(events[0].event_id.equals(waitingList.event_id)).toBe(true);
    expect(events[0].section_id.equals(waitingList.section_id)).toBe(true);
    expect(events[0].customer_id.equals(customer_id)).toBe(true);
  });

  test('não deve aceitar o mesmo cliente enquanto ele está pendente', () => {
    const waitingList = createWaitingList();
    const customer_id = new CustomerId();
    const same_customer_id = new CustomerId(customer_id.value);
    waitingList.addCustomer({ customer_id });

    expect(() =>
      waitingList.addCustomer({ customer_id: same_customer_id }),
    ).toThrow('Customer already in waiting list');
    expect(waitingList.entries.size).toBe(1);
    expect(waitingList.events.size).toBe(1);
  });

  test('deve aceitar de novo um cliente que já foi notificado', () => {
    const waitingList = createWaitingList();
    const customer_id = new CustomerId();
    waitingList.addCustomer({ customer_id });
    waitingList.notifyNextCustomer({ spot_id: new EventSpotId() });

    waitingList.addCustomer({ customer_id });

    expect(statuses(waitingList)).toEqual([NOTIFIED, PENDING]);
  });

  test('deve notificar o primeiro pendente e registrar o SpotOfferedToWaitingCustomer', () => {
    const waitingList = createWaitingList();
    const customer1 = new CustomerId();
    const spot_id = new EventSpotId();
    waitingList.addCustomer({ customer_id: customer1 });
    waitingList.addCustomer({ customer_id: new CustomerId() });

    waitingList.notifyNextCustomer({ spot_id });

    expect(statuses(waitingList)).toEqual([NOTIFIED, PENDING]);
    const offered = offeredEvents(waitingList);
    expect(offered).toHaveLength(1);
    expect(offered[0].aggregate_id.equals(waitingList.id)).toBe(true);
    expect(offered[0].customer_id.equals(customer1)).toBe(true);
    expect(offered[0].event_id.equals(waitingList.event_id)).toBe(true);
    expect(offered[0].section_id.equals(waitingList.section_id)).toBe(true);
    expect(offered[0].spot_id.equals(spot_id)).toBe(true);
  });

  test('não deve notificar novamente quem já foi notificado', () => {
    const waitingList = createWaitingList();
    const customer1 = new CustomerId();
    const customer2 = new CustomerId();
    waitingList.addCustomer({ customer_id: customer1 });
    waitingList.addCustomer({ customer_id: customer2 });

    waitingList.notifyNextCustomer({ spot_id: new EventSpotId() });
    waitingList.notifyNextCustomer({ spot_id: new EventSpotId() });
    waitingList.notifyNextCustomer({ spot_id: new EventSpotId() });

    expect(statuses(waitingList)).toEqual([NOTIFIED, NOTIFIED]);
    expect(
      offeredEvents(waitingList).map((event) => event.customer_id.value),
    ).toEqual([customer1.value, customer2.value]);
  });

  test('não deve fazer nada ao notificar uma fila vazia', () => {
    const waitingList = createWaitingList();

    waitingList.notifyNextCustomer({ spot_id: new EventSpotId() });

    expect(waitingList.entries.size).toBe(0);
    expect(waitingList.events.size).toBe(0);
  });
});
