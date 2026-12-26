import { IsString, MinLength, IsOptional, IsEmail, IsNotEmpty, ValidateIf } from 'class-validator';

export class LoginDto {
  // L'utilisateur envoie soit email, soit username — pas forcément les deux
  @IsOptional()
  @IsEmail()
  email?: string;

  // @ValidateIf → cette règle s'applique seulement s'il n'y a pas d'email.
  // Donc sans email NI username → erreur 400
  @ValidateIf((dto: LoginDto) => !dto.email)
  @IsString()
  @IsNotEmpty()
  username?: string;

  @IsString()
  @MinLength(6)
  password: string;
}
