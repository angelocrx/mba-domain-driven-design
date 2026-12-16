import { MikroORM, MySqlDriver } from '@mikro-orm/mysql';
import {
  CustomerSchema,
  EventSchema,
  EventSectionSchema,
  EventSpotSchema,
  PartnerSchema,
  WaitingListEntrySchema,
  WaitingListSchema,
} from '../../schemas';
import { Customer } from '../../../../domain/entities/customer.entity';
import { EventSpotId } from '../../../../domain/entities/event-spot';
import { Partner } from '../../../../domain/entities/partner.entity';
import { WaitingList } from '../../../../domain/entities/waiting-list';
import { WaitingListEntryStatus } from '../../../../domain/entities/waiting-list-entry';
import { CustomerMysqlRepository } from '../customer-mysql.repository';
import { EventMysqlRepository } from '../event-mysql.repository';
import { PartnerMysqlRepository } from '../partner-mysql.repository';
import { WaitingListMysqlRepository } from '../waiting-list-mysql.repository';

test('WaitingList repository', async () => {
  const orm = await MikroORM.init<MySqlDriver>({
    entities: [
      CustomerSchema,
      PartnerSchema,
      EventSchema,
      EventSectionSchema,
      EventSpotSchema,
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
  const em = orm.em.fork();
  const customerRepo = new CustomerMysqlRepository(em);
  const partnerRepo = new PartnerMysqlRepository(em);
  const eventRepo = new EventMysqlRepository(em);
  const waitingListRepo = new WaitingListMysqlRepository(em);
  const { PENDING, NOTIFIED } = WaitingListEntryStatus;

  const customers = [
    Customer.create({ name: 'Customer 1', cpf: '703.758.870-91' }),
    Customer.create({ name: 'Customer 2', cpf: '993.464.130-50' }),
    Customer.create({ name: 'Customer 3', cpf: '529.982.247-25' }),
    Customer.create({ name: 'Customer 4', cpf: '111.444.777-35' }),
  ];
  for (const customer of customers) {
    await customerRepo.add(customer);
  }

  const partner = Partner.create({ name: 'Partner 1' });
  await partnerRepo.add(partner);
  const event = partner.initEvent({
    name: 'Event 1',
    date: new Date(),
    description: 'Event 1 description',
  });
  event.addSection({ name: 'Section 1', price: 100, total_spots: 1 });
  event.addSection({ name: 'Section 2', price: 100, total_spots: 1 });
  await eventRepo.add(event);
  await em.flush();

  const [section, sectionWithoutList] = event.sections.values();
  const waitingList = WaitingList.create({
    event_id: event.id,
    section_id: section.id,
  });
  for (const customer of customers) {
    waitingList.addCustomer({ customer_id: customer.id });
  }
  await waitingListRepo.add(waitingList);
  await em.flush();
  await em.clear();

  let waitingListFound = await waitingListRepo.findByEventAndSection(
    event.id,
    section.id,
  );
  expect(waitingListFound).toBeInstanceOf(WaitingList);
  expect(waitingListFound.id.equals(waitingList.id)).toBeTruthy();
  expect(waitingListFound.event_id.equals(event.id)).toBeTruthy();
  expect(waitingListFound.section_id.equals(section.id)).toBeTruthy();
  expect(
    waitingListFound.entries.map((entry) => ({
      customer_id: entry.customer_id.value,
      position: entry.position,
      status: entry.status,
    })),
  ).toEqual(
    customers.map((customer, index) => ({
      customer_id: customer.id.value,
      position: index + 1,
      status: PENDING,
    })),
  );

  waitingListFound.notifyNextCustomer({ spot_id: new EventSpotId() });
  await waitingListRepo.add(waitingListFound);
  await em.flush();
  await em.clear();

  waitingListFound = await waitingListRepo.findById(waitingList.id);
  expect(waitingListFound.entries.map((entry) => entry.status)).toEqual([
    NOTIFIED,
    PENDING,
    PENDING,
    PENDING,
  ]);

  expect(
    await waitingListRepo.findByEventAndSection(
      event.id,
      sectionWithoutList.id,
    ),
  ).toBeNull();

  await orm.close();
});
