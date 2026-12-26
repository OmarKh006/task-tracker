import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Method, Slot } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length, Matches, ValidateIf } from 'class-validator';

const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class TitleDto {
  @ApiProperty() @trim @IsString() @Length(1, 200) title!: string;
}
export class MethodDto {
  @ApiProperty({ enum: Method }) @IsEnum(Method) method!: Method;
}
export class UpdateTaskDto {
  @ApiPropertyOptional() @IsOptional() @trim @IsString() @Length(1, 200) title?: string;
  @ApiPropertyOptional({
    nullable: true,
    example: '2026-12-27',
    description: 'null returns it to the drafts',
  })
  @ValidateIf((o) => o.day != null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day?: string | null;
  @ApiPropertyOptional({ enum: Slot }) @IsOptional() @IsEnum(Slot) slot?: Slot;
}
