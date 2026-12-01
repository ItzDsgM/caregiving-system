import {
  IsOptional,
  IsEnum,
  IsBoolean,
  IsString,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../../common/enums/user-role.enum';

export class FilterAdminUsersDto {
  @ApiPropertyOptional({
    description: 'Filter users by role',
    enum: UserRole,
    example: UserRole.CAREGIVER,
  })
  @IsOptional()
  @IsEnum(UserRole, { message: 'role must be CAREGIVER, CLIENT, or ADMIN' })
  role?: UserRole;

  @ApiPropertyOptional({
    description: 'Filter users by active/banned status (true = active, false = banned)',
    example: true,
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) => {
    if (obj.isActive === 'true' || obj.isActive === true) return true;
    if (obj.isActive === 'false' || obj.isActive === false) return false;
    return obj.isActive;
  })
  @IsBoolean({ message: 'isActive must be a boolean value' })
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Search by first name, last name, or email (case-insensitive)',
    example: 'carlos',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Page number (starting at 1)',
    example: 1,
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Items per page (1 to 100)',
    example: 50,
    default: 50,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;
}
