import { EventSpotReleased } from '../../events/domain-events/event-spot-released.event';
import { EventSpotId } from '../event-spot';
import { Event } from '../event.entity';
import { PartnerId } from '../partner.entity';
import { initOrm } from './helpers';

describe('Event Entity Unit Tests', () => {
  initOrm();
  it('deve criar um evento', () => {
    const event = Event.create({
      name: 'Evento 1',
      description: 'Descrição do evento 1',
      date: new Date(),
      partner_id: new PartnerId(),
    });

    event.addSection({
      name: 'Sessão 1',
      description: 'Descrição da sessão 1',
      total_spots: 100,
      price: 1000,
    });

    expect(event.sections.size).toBe(1);
    expect(event.total_spots).toBe(100);

    const [section] = event.sections;

    expect(section.spots.size).toBe(100);

    // const spot = EventSpot.create();

    // section.spots.add(spot);

    // console.dir(event.toJSON(), { depth: 10 });

    // não é valido
    // customer = new Customer({
    //   id: '123', new CustomerId() || new CustomerId('')
    //   name: 'João',
    //   cpf: '99346413050',
    // });
  });

  test('deve publicar todos os itens do evento', () => {
    const event = Event.create({
      name: 'Evento 1',
      description: 'Descrição do evento 1',
      date: new Date(),
      partner_id: new PartnerId(),
    });

    event.addSection({
      name: 'Sessão 1',
      description: 'Descrição da sessão 1',
      total_spots: 100,
      price: 1000,
    });

    event.addSection({
      name: 'Sessão 2',
      description: 'Descrição da sessão 2',
      total_spots: 1000,
      price: 50,
    });

    event.publishAll();

    expect(event.is_published).toBe(true);

    const [section1, section2] = event._sections.values();
    expect(section1.is_published).toBe(true);
    expect(section2.is_published).toBe(true);

    [...section1.spots, ...section2.spots].forEach((spot) => {
      expect(spot.is_published).toBe(true);
    });
  });

  describe('liberação de lugar', () => {
    function createEventWithTwoSections() {
      const event = Event.create({
        name: 'Evento 1',
        description: 'Descrição do evento 1',
        date: new Date(),
        partner_id: new PartnerId(),
      });
      event.addSection({ name: 'Sessão 1', total_spots: 2, price: 1000 });
      event.addSection({ name: 'Sessão 2', total_spots: 2, price: 50 });
      event.publishAll();
      return event;
    }

    function releasedEvents(event: Event) {
      return [...event.events].filter(
        (domainEvent) => domainEvent instanceof EventSpotReleased,
      ) as EventSpotReleased[];
    }

    test('deve liberar o lugar reservado e registrar o EventSpotReleased', () => {
      const event = createEventWithTwoSections();
      const section = event.sections.values()[1];
      const [spot1, spot2] = section.spots.values();
      event.markSpotAsReserved({ section_id: section.id, spot_id: spot1.id });
      event.markSpotAsReserved({ section_id: section.id, spot_id: spot2.id });

      event.markAsUnreserved({ spot_id: spot1.id });

      expect(spot1.is_reserved).toBe(false);
      expect(spot2.is_reserved).toBe(true);
      const released = releasedEvents(event);
      expect(released).toHaveLength(1);
      expect(released[0].aggregate_id.equals(event.id)).toBe(true);
      expect(released[0].section_id.equals(section.id)).toBe(true);
      expect(released[0].spot_id.equals(spot1.id)).toBe(true);
    });

    test('não deve liberar um lugar que não está reservado', () => {
      const event = createEventWithTwoSections();
      const [spot] = event.sections.values()[0].spots.values();

      expect(() => event.markAsUnreserved({ spot_id: spot.id })).toThrow(
        'Spot already unreserved',
      );
      expect(releasedEvents(event)).toHaveLength(0);
    });

    test('não deve liberar um lugar que não pertence ao evento', () => {
      const event = createEventWithTwoSections();

      expect(() =>
        event.markAsUnreserved({ spot_id: new EventSpotId() }),
      ).toThrow('Section not found');
      expect(releasedEvents(event)).toHaveLength(0);
    });
  });
});
