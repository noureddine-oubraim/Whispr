import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ILike } from 'typeorm';
import { User } from './entities/user.entity';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  // Faux repository : aucune vraie base n'est utilisée
  const users = { findOne: jest.fn(), save: jest.fn(), find: jest.fn() };
  const alice = { id: '1', username: 'alice', email: 'alice@test.com', password_hash: 'hash', bio: 'Salut' };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [UserService, { provide: getRepositoryToken(User), useValue: users }],
    }).compile();
    service = module.get(UserService);
  });

  it('enregistre bio et display_name sans renvoyer le password_hash', async () => {
    users.findOne.mockResolvedValue({ ...alice });

    const profile = await service.updateMe('1', { display_name: 'Alice D.', bio: 'Dev' });

    expect(users.save).toHaveBeenCalledWith(expect.objectContaining({ display_name: 'Alice D.', bio: 'Dev' }));
    expect(profile).not.toHaveProperty('password_hash');
  });

  it('refuse un username déjà pris', async () => {
    users.findOne
      .mockResolvedValueOnce({ ...alice }) // 1er appel : mon compte
      .mockResolvedValueOnce({ id: '2', username: 'bob' }); // 2e appel : le username demandé

    await expect(service.updateMe('1', { username: 'bob' })).rejects.toThrow(ConflictException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('le profil public ne montre ni email ni password_hash', async () => {
    users.findOne.mockResolvedValue({ ...alice });

    const profile = await service.getUserByUsername('alice');

    expect(profile.bio).toBe('Salut');
    expect(profile).not.toHaveProperty('email');
    expect(profile).not.toHaveProperty('password_hash');
  });

  it('recherche : ignore les majuscules et traite % comme un vrai caractère', async () => {
    users.find.mockResolvedValue([]);
    await service.searchUsers(' 50% ');
    expect(users.find).toHaveBeenCalledWith({ where: { username: ILike('%50\\%%') }, take: 10 });
  });

  it('recherche vide → aucun résultat, sans interroger la base', async () => {
    await expect(service.searchUsers()).resolves.toEqual([]);
    expect(users.find).not.toHaveBeenCalled();
  });

  it('erreur 404 si le user n\'existe pas', async () => {
    users.findOne.mockResolvedValue(null);

    await expect(service.getMe('inconnu')).rejects.toThrow(NotFoundException);
  });
});
