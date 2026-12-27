import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RoomClient } from './room.client';

describe('RoomClient', () => {
  const client = new RoomClient(new ConfigService({ ROOM_SERVICE_URL: 'http://rooms' }));
  // On remplace fetch : aucun vrai appel réseau n'est fait
  const fetchMock = jest.spyOn(global, 'fetch');
  const answer = (status: number, body?: unknown) =>
    fetchMock.mockResolvedValue({ status, json: () => Promise.resolve(body) } as Response);

  afterAll(() => fetchMock.mockRestore());

  it('200 → accès autorisé, avec le token transmis et la liste des membres', async () => {
    answer(200, { members: [{ user_id: 'alice' }, { user_id: 'bob' }] });
    await expect(client.assertMember('r1', 'Bearer x')).resolves.toEqual(['alice', 'bob']);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://rooms/rooms/r1',
      expect.objectContaining({ headers: { authorization: 'Bearer x' } }),
    );
  });

  // it.each → le même test, lancé une fois par valeur
  it.each([403, 404])('%i → accès refusé', async (status) => {
    answer(status);
    await expect(client.assertMember('r1', 'Bearer x')).rejects.toThrow(ForbiddenException);
  });

  it('erreur 500 → accès refusé par sécurité', async () => {
    answer(500);
    await expect(client.assertMember('r1', 'Bearer x')).rejects.toThrow(ServiceUnavailableException);
  });

  it('room-service en panne → accès refusé par sécurité', async () => {
    fetchMock.mockRejectedValue(new Error('panne'));
    await expect(client.assertMember('r1', 'Bearer x')).rejects.toThrow(ServiceUnavailableException);
  });
});
