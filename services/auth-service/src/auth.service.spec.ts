import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { User } from './entities/user.entity';
import { QueryFailedError } from 'typeorm';

// Jest ne sait pas charger ce module (une de ses dépendances est en format ESM).
// On le remplace : @InjectRedis() demande simplement le provider 'REDIS', fourni plus bas.
jest.mock('@nestjs-modules/ioredis', () => ({
  InjectRedis: () => jest.requireActual<typeof import('@nestjs/common')>('@nestjs/common').Inject('REDIS'),
}));

// 📘 Notion — Test unitaire : on teste une classe SEULE, sans vraie base ni vrai Redis.
// 📘 Notion — Mock : faux objet qui remplace une dépendance (possible grâce à l'injection).
describe('AuthService', () => {
  let service: AuthService;
  const users = { findOne: jest.fn(), create: jest.fn((data: unknown) => data), save: jest.fn<Promise<void>, [Partial<User> & { password?: string }]>() };
  const redis = { setex: jest.fn(), getdel: jest.fn(), del: jest.fn() };

  // Avant chaque test : compteurs remis à zéro et service neuf
  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: users },
        { provide: 'REDIS', useValue: redis },
        { provide: JwtService, useValue: new JwtService({ secret: 'cle_de_test' }) },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  const account = { username: 'alice', email: 'alice@test.com', password: 'secret1' };

  it('hash le mot de passe et ignore un id imposé par le client', async () => {
    users.findOne.mockResolvedValue(null); // Aucun compte existant

    const input = { ...account, id: 'id-de-bob' }; // Champ en trop, comme un attaquant
    await service.register(input);

    const saved = users.save.mock.calls[0][0]; // Ce qui a été envoyé à la base
    expect(saved.id).toBeUndefined();
    expect(saved.password).toBeUndefined();
    expect(await bcrypt.compare('secret1', saved.password_hash ?? '')).toBe(true);
  });

  it('refuse un email ou username déjà utilisé', async () => {
    users.findOne.mockResolvedValue({ id: '1' });

    await expect(service.register(account)).rejects.toThrow(ConflictException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('2 inscriptions simultanées → erreur 409, pas 500', async () => {
    users.findOne.mockResolvedValue(null);
    const duplicate = new QueryFailedError('INSERT', [], Object.assign(new Error(), { code: '23505' }));
    users.save.mockRejectedValueOnce(duplicate);

    await expect(service.register(account)).rejects.toThrow(ConflictException);
  });

  it('refuse un mauvais mot de passe', async () => {
    users.findOne.mockResolvedValue({ id: '1', password_hash: await bcrypt.hash('secret1', 4) });

    await expect(service.login({ username: 'alice', password: 'mauvais' })).rejects.toThrow(UnauthorizedException);
  });

  it('refresh : consomme l\'ancien token et en donne un nouveau, qui n\'est pas un JWT', async () => {
    redis.getdel.mockResolvedValue('1');
    users.findOne.mockResolvedValue({ id: '1', username: 'alice', email: 'alice@test.com' });

    const result = await service.refresh('ancien');

    expect(redis.getdel).toHaveBeenCalledWith('refresh:ancien');
    expect(result.refreshToken).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuse un refresh token inconnu ou déjà utilisé', async () => {
    redis.getdel.mockResolvedValue(null);

    await expect(service.refresh('inconnu')).rejects.toThrow(UnauthorizedException);
  });
});
