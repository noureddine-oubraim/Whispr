import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, In } from 'typeorm';
import { User } from './entities/user.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { isUniqueViolation } from './utils/unique-violation';

@Injectable()
export class UserService {
  constructor(
    // Injection du repository → permet de faire des requêtes sur la table users
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  // ─── GET MY PROFILE ─────────────────────────────────────────
  async getMe(userId: string) {
    // Cherche le user par son id (extrait du JWT)
    const user = await this.userRepository.findOne({ where: { id: userId } });

    // Si pas trouvé → erreur 404
    if (!user) throw new NotFoundException('Utilisateur introuvable');

    return this.toPrivateProfile(user);
  }

  // ─── UPDATE MY PROFILE ──────────────────────────────────────
  async updateMe(userId: string, dto: UpdateProfileDto) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Utilisateur introuvable');

    // Si l'user veut changer son username → vérifie qu'il est disponible
    if (dto.username && dto.username !== user.username) {
      const exists = await this.userRepository.findOne({
        where: { username: dto.username },
      });
      // Si le username est déjà pris par quelqu'un d'autre → erreur 409
      if (exists) throw new ConflictException('Username déjà utilisé');
    }

    // Object.assign → copie les champs du DTO dans l'objet user
    // Seulement les champs envoyés sont modifiés, les autres restent intacts
    // 🔒 Sans danger car ValidationPipe (main.ts) refuse tout champ absent du DTO (id, password_hash...)
    Object.assign(user, dto);
    try {
      await this.userRepository.save(user);
    } catch (error) {
      // Quelqu'un a pris ce username entre la vérification et l'enregistrement
      if (isUniqueViolation(error)) throw new ConflictException('Username déjà utilisé');
      throw error;
    }

    return this.toPrivateProfile(user);
  }

  // ─── GET USER BY USERNAME ────────────────────────────────────
  async getUserByUsername(username: string) {
    const user = await this.userRepository.findOne({ where: { username } });
    if (!user) throw new NotFoundException('Utilisateur introuvable');

    return this.toPublicProfile(user);
  }

  // ─── GET USERS BY IDS ───────────────────────────────────────
  // Utilisé par room-service (vérifier que les membres existent) et utile au frontend
  // (afficher le nom des membres). Les IDs inconnus sont simplement absents du résultat.
  async getUsersByIds(ids: string[]) {
    const users = await this.userRepository.find({ where: { id: In(ids) } });
    return users.map((user) => this.toPublicProfile(user));
  }

  // ─── SEARCH USERS ───────────────────────────────────────────
  async searchUsers(query: string = '') {
    const text = query.trim();
    if (!text) return []; // Rien à chercher

    // En SQL, % et _ veulent dire "n'importe quoi" : on met un \ devant pour chercher
    // le vrai caractère (sinon "%" renverrait tout le monde)
    const escaped = text.replace(/[\\%_]/g, '\\$&');

    // ILike(`%...%`) → username qui CONTIENT le texte, sans tenir compte des majuscules
    // Exemple: "NOUR" → trouve "nour.dev", "noureddine", "anour"
    const users = await this.userRepository.find({
      where: { username: ILike(`%${escaped}%`) },
      // Limite à 10 résultats pour ne pas surcharger
      take: 10,
    });

    return users.map(({ id, username, avatar_url }) => ({ id, username, avatar_url }));
  }

  // ─── CE QU'ON MONTRE D'UN USER (méthodes privées) ───────────
  // 🔒 On liste les champs autorisés : un futur champ secret ne pourra pas sortir par oubli

  // Visible par tout le monde
  private toPublicProfile(user: User) {
    return {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      bio: user.bio,
      avatar_url: user.avatar_url,
      created_at: user.created_at,
    };
  }

  // Visible seulement par le user lui-même : avec l'email, mais jamais le password_hash
  private toPrivateProfile(user: User) {
    return { ...this.toPublicProfile(user), email: user.email };
  }
}
