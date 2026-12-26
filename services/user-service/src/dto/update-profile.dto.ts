import { IsString, IsOptional, Matches, MinLength, MaxLength, ValidateIf } from 'class-validator';

export class UpdateProfileDto {
  // Optionnel, mais ne peut pas être null (contrairement à @IsOptional qui l'accepte)
  @ValidateIf((dto: UpdateProfileDto) => dto.username !== undefined)
  @IsString()
  @Matches(/^[a-zA-Z0-9._]{3,20}$/, {
    message: 'Username: lettres, chiffres, point et _ uniquement (3-20 caractères)',
  })
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  display_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  bio?: string;
}