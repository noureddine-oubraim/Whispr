import { JwtService } from '@nestjs/jwt';
import { MessageGateway } from './message.gateway';

type Middleware = (socket: unknown, next: (error?: Error) => void) => void;

describe('MessageGateway', () => {
  const jwt = new JwtService({ secret: 'cle-de-test' });
  const emit = jest.fn();
  const server = { use: jest.fn(), to: jest.fn(() => ({ emit })) };
  let gateway: MessageGateway;

  beforeEach(() => {
    jest.clearAllMocks();
    gateway = new MessageGateway(jwt);
    Object.assign(gateway, { server }); // En vrai, c'est @WebSocketServer() qui le remplit
  });

  // Simule une connexion et retourne ce que le middleware a décidé
  function connect(token?: string) {
    gateway.afterInit(server as never);
    const middleware = (server.use.mock.calls as [Middleware][])[0][0];
    const socket = { handshake: { auth: { token } }, data: {} };
    const next = jest.fn();
    middleware(socket, next);
    return { socket, next };
  }

  it('accepte un token valide et retient le user', () => {
    const { socket, next } = connect(jwt.sign({ sub: 'alice' }, { expiresIn: '15m' }));
    expect(next).toHaveBeenCalledWith();
    expect(socket.data).toMatchObject({ userId: 'alice' });
  });

  it.each([
    ['absent', undefined],
    ['expiré', jwt.sign({ sub: 'alice' }, { expiresIn: '-1s' })],
    ['signé avec une autre clé', new JwtService({ secret: 'pirate' }).sign({ sub: 'alice' }, { expiresIn: '15m' })],
  ])('refuse un token %s', (_cas, token) => {
    expect(connect(token).next).toHaveBeenCalledWith(new Error('unauthorized'));
  });

  it('envoie seulement aux utilisateurs demandés', () => {
    const read = { message_id: 'm1', room_id: 'r1', user_id: 'bob' };
    gateway.sendToUsers(['alice'], 'message_read', read);
    expect(server.to).toHaveBeenCalledWith(['user:alice']);
    expect(emit).toHaveBeenCalledWith('message_read', read);
  });

  it('n’envoie à personne si la liste est vide', () => {
    gateway.sendToUsers([], 'message_read', { message_id: 'm1', room_id: 'r1', user_id: 'bob' });
    expect(server.to).not.toHaveBeenCalled();
  });
});
