import { IsOptional, IsIn } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CaregiverVerificationStatus } from '../../common/enums/caregiver-verification-status.enum';

export class FilterVerificationsDto {
  @ApiPropertyOptional({
    description: 'Filter caregiver verification requests by status',
    enum: [...Object.values(CaregiverVerificationStatus), 'ALL'],
    example: CaregiverVerificationStatus.PENDING,
  })
  @IsOptional()
  @IsIn([...Object.values(CaregiverVerificationStatus), 'ALL'], {
    message: 'status must be UNVERIFIED, PENDING, APPROVED, REJECTED, or ALL',
  })
  status?: CaregiverVerificationStatus | 'ALL';
}
