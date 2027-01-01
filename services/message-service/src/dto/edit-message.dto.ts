import { IsString, MaxLength } from 'class-validator';

export class EditMessageDto {
  // Seul le texte se modifie : ni la room, ni l'auteur, ni le type
  @IsString()
  @MaxLength(4000)
  content: string;
}
