import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PageDto {
  // Dans une URL tout est du texte (?page=2 → "2") : @Type le convertit en nombre,
  // puis on refuse "abc", 0 et les nombres négatifs (erreur 400)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;
}
