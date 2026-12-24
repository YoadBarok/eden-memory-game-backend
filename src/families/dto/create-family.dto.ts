import { IsString, Length, Matches } from 'class-validator';

export class CreateFamilyDto {
  @IsString()
  @Length(1, 40)
  @Matches(/\S/, { message: 'name must not be blank' })
  name!: string;
}
