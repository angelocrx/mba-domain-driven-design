import { EntityManager, MikroORM, MySqlDriver } from '@mikro-orm/mysql';
import { ApplicationService } from '../../common/application/application.service';
import { IDomainEvent } from '../../common/domain/domain-event';
import { DomainEventManager } from '../../common/domain/domain-event-manager';
import { UnitOfWorkMikroOrm } from '../../common/infra/unit-of-work-mikro-orm';
import { Customer } from '../domain/entities/customer.entity';
import { Event } from '../domain/entities/event.entity';
import { OrderId, OrderStatus } from '../domain/entities/order.entity';
import { Partner } from '../domain/entities/partner.entity';
import { WaitingListEntryStatus } from '../domain/entities/waiting-list-entry';
import { SpotOfferedToWaitingCustomer } from '../domain/events/domain-events/spot-offered-to-waiting-customer.event';
import { SpotOfferedToWaitingCustomerIntegrationEvent } from '../domain/events/integration-events/spot-offered-to-waiting-customer.int-events';
import { CustomerMysqlRepository } from '../infra/db/repositories/customer-mysql.repository';
import { EventMysqlRepository } from '../infra/db/repositories/event-mysql.repository';
import { OrderMysqlRepository } from '../infra/db/repositories/order-mysql.repository';
import { PartnerMysqlRepository } from '../infra/db/repositories/partner-mysql.repository';
import { SpotReservationMysqlRepository } from '../infra/db/repositories/spot-reservation-mysql.repository';
import { WaitingListMysqlRepository } from '../infra/db/repositories/waiting-list-mysql.repository';
import {
  CustomerSchema,
  EventSchema,
  EventSectionSchema,
  EventSpotSchema,
  OrderSchema,
  PartnerSchema,
  SpotReservationSchema,
  WaitingListEntrySchema,
  WaitingListSchema,
} from '../infra/db/schemas';
import { NotifyWaitingCustomerHandler } from './handlers/notify-waiting-customer.handler';
import { OrderGeneralHandler } from './handlers/order-general.handler';
import { OrderService } from './order.service';
import { PaymentGateway } from './payment.gateway';
import { WaitingListService } from './waiting-list.service';

describe('Cancelamento de pedido de ponta a ponta', () => {
  const { PENDING, NOTIFIED } = WaitingListEntryStatus;

  let orm: MikroORM;
  let em: EntityManager;
  let unitOfWork: UnitOfWorkMikroOrm;
  let eventRepo: EventMysqlRepository;
  let orderRepo: OrderMysqlRepository;
  let spotReservationRepo: SpotReservationMysqlRepository;
  let orderService: OrderService;
  let waitingListService: WaitingListService;
  let publishedEvents: string[];
  const integrationEventsQueue = { add: jest.fn() };

  let partner: Partner;
  let event: Event;
  let buyer: Customer;
  let waitingCustomer1: Customer;
  let waitingCustomer2: Customer;

  beforeAll(async () => {
    orm = await MikroORM.init<MySqlDriver>({
      entities: [
        CustomerSchema,
        PartnerSchema,
        EventSchema,
        EventSectionSchema,
        EventSpotSchema,
        OrderSchema,
        SpotReservationSchema,
        WaitingListSchema,
        WaitingListEntrySchema,
      ],
      dbName: 'events',
      host: 'localhost',
      port: 3306,
      user: 'root',
      password: 'root',
      type: 'mysql',
      forceEntityConstructor: true,
    });
    await orm.schema.refreshDatabase();
    em = orm.em.fork();

    unitOfWork = new UnitOfWorkMikroOrm(em);
    const domainEventManager = new DomainEventManager();
    const applicationService = new ApplicationService(
      unitOfWork,
      domainEventManager,
    );
    const customerRepo = new CustomerMysqlRepository(em);
    const partnerRepo = new PartnerMysqlRepository(em);
    const waitingListRepo = new WaitingListMysqlRepository(em);
    eventRepo = new EventMysqlRepository(em);
    orderRepo = new OrderMysqlRepository(em);
    spotReservationRepo = new SpotReservationMysqlRepository(em);
    orderService = new OrderService(
      orderRepo,
      customerRepo,
      eventRepo,
      spotReservationRepo,
      unitOfWork,
      new PaymentGateway(),
      applicationService,
    );
    waitingListService = new WaitingListService(
      waitingListRepo,
      customerRepo,
      eventRepo,
      applicationService,
    );

    const orderGeneralHandler = new OrderGeneralHandler(
      eventRepo,
      spotReservationRepo,
      domainEventManager,
    );
    OrderGeneralHandler.listensTo().forEach((eventName) =>
      domainEventManager.register(eventName, (domainEvent) =>
        orderGeneralHandler.handle(domainEvent),
      ),
    );
    const notifyWaitingCustomerHandler = new NotifyWaitingCustomerHandler(
      waitingListRepo,
      domainEventManager,
    );
    NotifyWaitingCustomerHandler.listensTo().forEach((eventName) =>
      domainEventManager.register(eventName, (domainEvent) =>
        notifyWaitingCustomerHandler.handle(domainEvent),
      ),
    );
    domainEventManager.registerForIntegrationEvent(
      SpotOfferedToWaitingCustomer.name,
      async (domainEvent) => {
        await integrationEventsQueue.add(
          new SpotOfferedToWaitingCustomerIntegrationEvent(domainEvent),
        );
      },
    );
    domainEventManager.register('*', (domainEvent: IDomainEvent) => {
      publishedEvents.push(domainEvent.constructor.name);
    });

    buyer = Customer.create({ name: 'Customer 1', cpf: '703.758.870-91' });
    waitingCustomer1 = Customer.create({
      name: 'Customer 2',
      cpf: '993.464.130-50',
    });
    waitingCustomer2 = Customer.create({
      name: 'Customer 3',
      cpf: '529.982.247-25',
    });
    await customerRepo.add(buyer);
    await customerRepo.add(waitingCustomer1);
    await customerRepo.add(waitingCustomer2);

    partner = Partner.create({ name: 'Partner 1' });
    await partnerRepo.add(partner);
    await unitOfWork.commit();
  });

  beforeEach(async () => {
    publishedEvents = [];
    integrationEventsQueue.add.mockClear();
    event = partner.initEvent({
      name: 'Event 1',
      description: 'Event 1',
      date: new Date(),
    });
    event.addSection({ name: 'Section 1', price: 100, total_spots: 1 });
    event.publishAll();
    await eventRepo.add(event);
    await unitOfWork.commit();
    em.clear();
  });

  afterAll(async () => {
    await orm.close();
  });

  function ids() {
    const [section] = event.sections.values();
    const [spot] = section.spots.values();
    return {
      event_id: event.id.value,
      section_id: section.id.value,
      spot_id: spot.id.value,
    };
  }

  async function buySpot() {
    const order = await orderService.create({
      ...ids(),
      customer_id: buyer.id.value,
      card_token: 'tok_visa',
    });
    em.clear();
    return order.id.value;
  }

  async function joinWaitingList(customer: Customer) {
    const { event_id, section_id } = ids();
    await waitingListService.join({
      event_id,
      section_id,
      customer_id: customer.id.value,
    });
    em.clear();
  }

  async function cancelOrder(order_id: string) {
    publishedEvents = [];
    try {
      return await orderService.cancel(event.id.value, order_id);
    } finally {
      em.clear();
    }
  }

  async function findSpot() {
    const eventFound = await eventRepo.findById(event.id);
    return eventFound.sections.values()[0].spots.values()[0];
  }

  async function findWaitingListStatuses() {
    const { event_id, section_id } = ids();
    const entries = await waitingListService.list({ event_id, section_id });
    return entries.map((entry) => [entry.customer_id.value, entry.status]);
  }

  test('deve liberar o lugar, remover a reserva e notificar o primeiro da fila', async () => {
    const { event_id, section_id, spot_id } = ids();
    const order_id = await buySpot();
    await joinWaitingList(waitingCustomer1);
    await joinWaitingList(waitingCustomer2);
    expect((await findSpot()).is_reserved).toBe(true);
    expect(await spotReservationRepo.findById(spot_id)).not.toBeNull();
    em.clear();

    await cancelOrder(order_id);

    expect((await orderRepo.findById(order_id)).status).toBe(
      OrderStatus.CANCELLED,
    );
    expect((await findSpot()).is_reserved).toBe(false);
    expect(await spotReservationRepo.findById(spot_id)).toBeNull();
    expect(await findWaitingListStatuses()).toEqual([
      [waitingCustomer1.id.value, NOTIFIED],
      [waitingCustomer2.id.value, PENDING],
    ]);
    expect(publishedEvents).toEqual([
      'OrderCancelled',
      'EventSpotReleased',
      'SpotOfferedToWaitingCustomer',
    ]);
    expect(integrationEventsQueue.add).toHaveBeenCalledTimes(1);
    expect(integrationEventsQueue.add).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: 'SpotOfferedToWaitingCustomerIntegrationEvent',
        payload: {
          customer_id: waitingCustomer1.id.value,
          event_id,
          section_id,
          spot_id,
        },
      }),
    );
  });

  test('deve liberar o lugar sem notificar ninguém quando não há fila', async () => {
    const order_id = await buySpot();

    await cancelOrder(order_id);

    expect((await findSpot()).is_reserved).toBe(false);
    expect(await spotReservationRepo.findById(ids().spot_id)).toBeNull();
    expect(publishedEvents).toEqual(['OrderCancelled', 'EventSpotReleased']);
    expect(integrationEventsQueue.add).not.toHaveBeenCalled();
  });

  test('não deve reagir de novo quando o pedido já foi cancelado', async () => {
    const order_id = await buySpot();
    await joinWaitingList(waitingCustomer1);
    await joinWaitingList(waitingCustomer2);
    await cancelOrder(order_id);

    await expect(cancelOrder(order_id)).rejects.toThrow(
      'Order already cancelled',
    );

    expect(publishedEvents).toEqual([]);
    expect(await findWaitingListStatuses()).toEqual([
      [waitingCustomer1.id.value, NOTIFIED],
      [waitingCustomer2.id.value, PENDING],
    ]);
    expect(integrationEventsQueue.add).toHaveBeenCalledTimes(1);
  });

  test('não deve cancelar um pedido que não existe', async () => {
    await expect(cancelOrder(new OrderId().value)).rejects.toThrow(
      'Order not found',
    );
    expect(publishedEvents).toEqual([]);
  });
});
