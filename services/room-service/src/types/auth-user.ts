// 📘 Notion — Interface : décrit la forme d'un objet. Elle sert seulement à la vérification
//    du code et disparaît une fois compilée en JavaScript.

// Contenu du token JWT, tel que signé par auth-service
export interface JwtPayload {
  sub: string; // "subject" = id du user (nom standard dans un JWT)
  email: string;
  username: string;
}

// Utilisateur connecté : ce que JwtStrategy.validate() met dans req.user
export interface AuthUser {
  id: string;
  email: string;
  username: string;
}
